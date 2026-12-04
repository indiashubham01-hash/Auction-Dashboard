import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import type { AuctionSnapshot, PlayerRecord, TeamRecord } from "./auction-types";
import {
  formatLotNumber,
  formatPoints,
  formatRoleLabel,
  getBuildingLeadership,
  getRetainedRoleBadge,
  isRetainedPlayer,
} from "./bidding-engine";

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function mapPlayerExportRow(
  p: PlayerRecord,
  teamMap: Map<string, TeamRecord>,
  includePrivate: boolean
) {
  const wonTeam = p.winning_team_id ? teamMap.get(p.winning_team_id)?.name ?? p.winning_team_id : "—";
  const base: Record<string, string | number> = {
    Lot: formatLotNumber(p.lot_number),
    "Full Name": p.full_name,
    Role: formatRoleLabel(p.role),
    "Batting Style": p.batting_style,
    "Bowling Style": p.bowling_style,
    "Home Building": p.building,
    Status: isRetainedPlayer(p) ? "RETAINED" : p.status,
    "Bought By": wonTeam,
    "Final Price (Pts)": p.final_price ?? 0,
    Bio: p.bio || "—",
  };
  if (includePrivate) {
    base["Room No"] = p.room_number || "—";
    base["Phone Number"] = p.phone_number || "—";
  }
  return base;
}

export function exportBuildingRosterCsv(
  team: TeamRecord,
  players: PlayerRecord[],
  includePrivate = false
) {
  const teamPlayers = players.filter((p) => p.status === "SOLD" && p.winning_team_id === team.id);
  const headers = [
    "Lot",
    "Full Name",
    "Role",
    "Batting",
    "Bowling",
    "Home Building",
    "Bought Price (Pts)",
    ...(includePrivate ? ["Room No", "Phone Number"] : []),
  ];
  const rows = teamPlayers.map((p) => [
    formatLotNumber(p.lot_number),
    p.full_name,
    formatRoleLabel(p.role),
    p.batting_style,
    p.bowling_style,
    p.building,
    getRetainedRoleBadge(p, team.id) ?? (p.final_price ?? 0),
    ...(includePrivate ? [p.room_number || "", p.phone_number || ""] : []),
  ]);

  const lead = getBuildingLeadership(team.id);
  const csvLines = [
    [
      team.name,
      "Captain:",
      lead?.captain ?? "—",
      "Owner:",
      lead?.owner ?? "—",
      "Remaining Purse:",
      team.remaining_purse,
      "Players:",
      `${teamPlayers.length}/${team.max_squad_size}`,
    ],
    [],
    headers,
    ...rows,
  ]
    .map((r) => r.map(escapeCsvCell).join(","))
    .join("\r\n");

  const slug = team.slug;
  triggerDownload(
    new Blob([csvLines], { type: "text/csv;charset=utf-8;" }),
    `mlv-roster-${slug}.csv`
  );
}

export function exportBuildingRosterExcel(
  team: TeamRecord,
  players: PlayerRecord[],
  includePrivate = false
) {
  const teamPlayers = players.filter((p) => p.status === "SOLD" && p.winning_team_id === team.id);
  const map = new Map([[team.id, team]]);
  const rows = teamPlayers.map((p) => mapPlayerExportRow(p, map, includePrivate));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(
    rows.length > 0
      ? rows
      : [{ Info: `No players bought yet by ${team.name}` }]
  );
  XLSX.utils.book_append_sheet(wb, ws, team.name.slice(0, 31));
  const wbout = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  triggerDownload(
    new Blob([wbout], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    `mlv-roster-${team.slug}.xlsx`
  );
}

export function exportBuildingRosterPdf(
  team: TeamRecord,
  players: PlayerRecord[],
  includePrivate = false
) {
  const teamPlayers = players.filter((p) => p.status === "SOLD" && p.winning_team_id === team.id);
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });

  doc.setFillColor(11, 9, 24);
  doc.rect(0, 0, 595, 86, "F");
  doc.setTextColor(246, 206, 108);
  doc.setFontSize(17);
  doc.text("MLV TOURNAMENT CRICKET AUCTION", 40, 34);
  doc.setTextColor(246, 241, 226);
  doc.setFontSize(12);
  doc.text(`${team.name} — Official Building Squad Roster`, 40, 55);
  const lead = getBuildingLeadership(team.id);
  doc.setFontSize(9.5);
  doc.setTextColor(202, 182, 166);
  doc.text(
    `Captain: ${lead?.captain ?? "—"}  |  Owner: ${lead?.owner ?? "—"}  |  Purse: ${formatPoints(team.remaining_purse)} Pts  |  Squad: ${teamPlayers.length}/${team.max_squad_size}`,
    40,
    73
  );

  const head = [
    ["Lot", "Player", "Role", "Bat / Bowl", "Price (Pts)", ...(includePrivate ? ["Contact"] : [])],
  ];
  const body =
    teamPlayers.length > 0
      ? teamPlayers.map((p) => [
          formatLotNumber(p.lot_number),
          p.full_name,
          formatRoleLabel(p.role),
          `${p.batting_style} / ${p.bowling_style}`,
          getRetainedRoleBadge(p, team.id) ?? formatPoints(p.final_price ?? 0),
          ...(includePrivate ? [`${p.room_number || ""} · ${p.phone_number || ""}`] : []),
        ])
      : [["—", "No players purchased yet", "—", "—", "0"]];

  autoTable(doc, {
    startY: 102,
    head,
    body,
    styles: { fontSize: 9.5, cellPadding: 6 },
    headStyles: { fillColor: [107, 21, 35], textColor: [246, 241, 226] },
    alternateRowStyles: { fillColor: [248, 245, 238] },
  });

  doc.save(`mlv-roster-${team.slug}.pdf`);
}

export function exportFullReportCsv(snapshot: AuctionSnapshot, includePrivate = false) {
  const teamMap = new Map(snapshot.teams.map((t) => [t.id, t]));
  const rows = snapshot.players.map((p) => mapPlayerExportRow(p, teamMap, includePrivate));
  const headers = Object.keys(
    rows[0] || {
      Lot: "",
      "Full Name": "",
      Role: "",
      Status: "",
      "Bought By": "",
      "Final Price (Pts)": "",
    }
  );
  const lines = [
    headers,
    ...rows.map((r) => headers.map((h) => r[h as keyof typeof r])),
  ]
    .map((line) => line.map(escapeCsvCell).join(","))
    .join("\r\n");

  triggerDownload(
    new Blob([lines], { type: "text/csv;charset=utf-8;" }),
    "mlv-complete-auction-report.csv"
  );
}

export function exportFullReportExcel(snapshot: AuctionSnapshot, includePrivate = false) {
  const wb = XLSX.utils.book_new();
  const teamMap = new Map(snapshot.teams.map((t) => [t.id, t]));

  const summaryRows = snapshot.teams.map((t) => {
    const lead = getBuildingLeadership(t.id);
    return {
      Building: t.name,
      Captain: lead?.captain ?? "—",
      Owner: lead?.owner ?? "—",
      "Players Bought": `${t.players_bought}/${t.max_squad_size}`,
      "Total Spent (Pts)": t.total_purse - t.remaining_purse,
      "Remaining Purse (Pts)": t.remaining_purse,
      "Max Possible Bid (Pts)": t.max_possible_bid,
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), "Buildings Summary");

  const allPlayerRows = snapshot.players.map((p) => mapPlayerExportRow(p, teamMap, includePrivate));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(allPlayerRows.length > 0 ? allPlayerRows : [{ Info: "No registered players yet" }]),
    "All Players"
  );

  for (const team of snapshot.teams) {
    const roster = snapshot.players
      .filter((p) => p.status === "SOLD" && p.winning_team_id === team.id)
      .map((p) => mapPlayerExportRow(p, teamMap, includePrivate));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(roster.length > 0 ? roster : [{ Info: `No players bought by ${team.name}` }]),
      team.name.slice(0, 31)
    );
  }

  const wbout = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  triggerDownload(
    new Blob([wbout], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    "mlv-complete-auction-report.xlsx"
  );
}

export function exportFullReportPdf(snapshot: AuctionSnapshot, includePrivate = false) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const teamMap = new Map(snapshot.teams.map((t) => [t.id, t]));
  const soldPlayers = snapshot.players.filter((p) => p.status === "SOLD");
  const totalSpent = snapshot.teams.reduce((sum, t) => sum + (t.total_purse - t.remaining_purse), 0);

  doc.setFillColor(11, 9, 24);
  doc.rect(0, 0, 842, 74, "F");
  doc.setTextColor(246, 206, 108);
  doc.setFontSize(17);
  doc.text("MLV TOURNAMENT CRICKET AUCTION — COMPLETE REPORT", 36, 32);
  doc.setTextColor(226, 218, 209);
  doc.setFontSize(10);
  doc.text(
    `Organized by MLV PG Service & Mess  |  Sold: ${soldPlayers.length}  |  Total Players: ${snapshot.players.length}  |  Points Spent: ${formatPoints(totalSpent)} Pts`,
    36,
    54
  );

  autoTable(doc, {
    startY: 88,
    head: [["Building", "Captain / Owner", "Players Bought", "Points Spent", "Remaining Purse", "Max Possible Bid"]],
    body: snapshot.teams.map((t) => {
      const lead = getBuildingLeadership(t.id);
      return [
        t.name,
        lead ? `${lead.captain} / ${lead.owner}` : "—",
        `${t.players_bought}/${t.max_squad_size}`,
        formatPoints(t.total_purse - t.remaining_purse),
        formatPoints(t.remaining_purse),
        formatPoints(t.max_possible_bid),
      ];
    }),
    styles: { fontSize: 9, cellPadding: 5 },
    headStyles: { fillColor: [27, 13, 45], textColor: [246, 206, 108] },
  });

  const afterTeamsY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 220;

  autoTable(doc, {
    startY: afterTeamsY + 18,
    head: [
      ["Lot", "Player Name", "Role", "Building Origin", "Status", "Winning Building", "Final Price", ...(includePrivate ? ["Phone / Room"] : [])],
    ],
    body:
      snapshot.players.length > 0
        ? snapshot.players.map((p) => [
            formatLotNumber(p.lot_number),
            p.full_name,
            formatRoleLabel(p.role),
            p.building,
            isRetainedPlayer(p) ? "RETAINED" : p.status,
            p.winning_team_id ? teamMap.get(p.winning_team_id)?.name ?? "—" : "—",
            isRetainedPlayer(p)
              ? getRetainedRoleBadge(p, p.winning_team_id) ?? "Retained (0 Pts)"
              : p.final_price
              ? formatPoints(p.final_price)
              : "—",
            ...(includePrivate ? [`${p.phone_number || ""} (${p.room_number || ""})`] : []),
          ])
        : [["—", "No players registered in database yet", "—", "—", "—", "—", "—"]],
    styles: { fontSize: 8.5, cellPadding: 4.5 },
    headStyles: { fillColor: [107, 21, 35], textColor: [246, 241, 226] },
  });

  doc.save("mlv-complete-auction-report.pdf");
}
