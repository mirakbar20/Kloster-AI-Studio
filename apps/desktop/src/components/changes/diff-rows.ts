import { diffLines, type Change } from "diff";

export interface DiffRow {
  type: "added" | "removed" | "context";
  text: string;
  line: number;
  key: number;
}

/** A stretch of unchanged lines. It is only ever folded with its size in view, never dropped. */
export interface UnchangedGap {
  key: number;
  rows: DiffRow[];
}

export type DiffBlock = { rows: DiffRow[]; gap: null } | { rows: null; gap: UnchangedGap };

const MAX_ROWS = 1_500;
const CONTEXT_ROWS = 3;
const MIN_GAP_ROWS = 4;

function toRows(changes: Change[]): DiffRow[] {
  const rows: DiffRow[] = [];
  let key = 0;
  let oldLine = 1;
  let newLine = 1;

  for (const change of changes) {
    const lines = change.value.split("\n");

    if (lines.at(-1) === "") {
      lines.pop();
    }

    for (const line of lines) {
      const type = change.added ? "added" : change.removed ? "removed" : "context";

      rows.push({
        type,
        text: line,
        line: type === "removed" ? oldLine : newLine,
        key: (key += 1),
      });

      if (type !== "added") {
        oldLine += 1;
      }

      if (type !== "removed") {
        newLine += 1;
      }
    }
  }

  return rows;
}

function foldUnchanged(rows: DiffRow[]): DiffBlock[] {
  const blocks: DiffBlock[] = [];
  let index = 0;

  while (index < rows.length) {
    const start = index;
    const unchanged = rows[start].type === "context";

    while (index < rows.length && (rows[index].type === "context") === unchanged) {
      index += 1;
    }

    const segment = rows.slice(start, index);
    const head = start === 0 ? 0 : CONTEXT_ROWS;
    const tail = index === rows.length ? 0 : CONTEXT_ROWS;

    if (!unchanged || segment.length - head - tail < MIN_GAP_ROWS) {
      blocks.push({ rows: segment, gap: null });
      continue;
    }

    const hidden = segment.slice(head, segment.length - tail);
    blocks.push(
      { rows: segment.slice(0, head), gap: null },
      { rows: null, gap: { key: hidden[0].key, rows: hidden } },
      { rows: segment.slice(segment.length - tail), gap: null },
    );
  }

  return blocks;
}

function limitRows(blocks: DiffBlock[]): { blocks: DiffBlock[]; truncated: boolean } {
  const limited: DiffBlock[] = [];
  let remaining = MAX_ROWS;

  for (const block of blocks) {
    if (block.rows && block.rows.length > remaining) {
      limited.push({ rows: block.rows.slice(0, remaining), gap: null });
      return { blocks: limited, truncated: true };
    }

    remaining -= block.rows?.length ?? 0;
    limited.push(block);
  }

  return { blocks: limited, truncated: false };
}

export function buildDiff(
  baseContent: string | null | undefined,
  proposedContent: string | null | undefined,
): { blocks: DiffBlock[]; truncated: boolean; added: number; removed: number } {
  const rows = toRows(diffLines(baseContent ?? "", proposedContent ?? ""));

  return {
    ...limitRows(foldUnchanged(rows)),
    added: rows.filter((row) => row.type === "added").length,
    removed: rows.filter((row) => row.type === "removed").length,
  };
}
