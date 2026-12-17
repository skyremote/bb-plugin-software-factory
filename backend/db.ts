// Read-only SQLite handles, opened on first use and closed with the plugin.
import { existsSync, statSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

interface Handle { db: DatabaseSync; inode: string }

const inodeOf = (file: string): string => {
  const { dev, ino } = statSync(file);
  return `${dev}:${ino}`;
};

export class ReadOnlyDatabases {
  private readonly handles = new Map<string, Handle>();
  private closed = false;

  open(file: string, busyTimeout = 100): DatabaseSync {
    if (this.closed) throw new Error("Software Factory is stopped");
    const known = this.handles.get(file);
    if (known) return known.db;
    if (!existsSync(file)) throw new Error("Database is not installed");
    const inode = inodeOf(file);
    const db = new DatabaseSync(file, {
      readOnly: true, enableDoubleQuotedStringLiterals: false, allowExtension: false,
    });
    db.exec(`PRAGMA query_only=ON;PRAGMA busy_timeout=${busyTimeout};PRAGMA cache_size=-512;PRAGMA temp_store=MEMORY;PRAGMA trusted_schema=OFF;`);
    this.handles.set(file, { db, inode });
    return db;
  }

  /**
   * Drops handles whose file was replaced or removed, for example by a restore
   * or a plugin reinstall. An open handle would keep serving the old file.
   * Returns true when anything was dropped, so callers can drop their caches.
   */
  dropReplaced(): boolean {
    let dropped = false;
    for (const [file, { db, inode }] of this.handles) {
      if (existsSync(file) && inodeOf(file) === inode) continue;
      db.close();
      this.handles.delete(file);
      dropped = true;
    }
    return dropped;
  }

  close(): void {
    this.closed = true;
    for (const { db } of this.handles.values()) db.close();
    this.handles.clear();
  }
}

/** Runs `read` against one consistent view. Do not nest on the same handle. */
export function consistently<T>(db: DatabaseSync, read: () => T): T {
  db.exec("BEGIN");
  try {
    return read();
  } finally {
    db.exec("ROLLBACK");
  }
}

// node:sqlite types rows as loose records. Each caller states its projection.
export const all = <Row>(db: DatabaseSync, sql: string, ...args: SQLInputValue[]): Row[] =>
  db.prepare(sql).all(...args) as unknown as Row[];
export const one = <Row>(db: DatabaseSync, sql: string, ...args: SQLInputValue[]): Row | undefined =>
  db.prepare(sql).get(...args) as unknown as Row | undefined;
