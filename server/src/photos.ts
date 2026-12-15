/**
 * Photo files. With an R2 bucket bound as PHOTOS they go there (10 GB free).
 * Without one they're kept in the garage itself, where the free plan allows 1 GB.
 */
const MAX_PHOTO = 10_000_000;
const MAX_PHOTOS = 5_000;
const MAX_STORED = 850_000_000;
const PIECE = 1_000_000;

export class PhotoStore {
  constructor(
    private readonly sql: SqlStorage,
    private readonly bucket: R2Bucket | undefined,
    private readonly garageId: () => string
  ) {}

  createTables(): void {
    this.sql.exec(`
      CREATE TABLE photos (id TEXT PRIMARY KEY, size INTEGER NOT NULL, in_bucket INTEGER NOT NULL);
      CREATE TABLE photo_pieces (
        id TEXT NOT NULL, piece INTEGER NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY (id, piece)
      ) WITHOUT ROWID;
    `);
  }

  ids(): string[] {
    return this.sql
      .exec<{ id: string }>('SELECT id FROM photos ORDER BY id')
      .toArray()
      .map((row) => row.id);
  }

  async get(id: string): Promise<ArrayBuffer | null> {
    const photo = this.find(id);

    if (!photo) {
      return null;
    }

    if (photo.in_bucket) {
      return (await (await this.bucket?.get(this.key(id)))?.arrayBuffer()) ?? null;
    }

    const bytes = new Uint8Array(photo.size);
    let offset = 0;

    for (const row of this.sql.exec<{ bytes: ArrayBuffer }>(
      'SELECT bytes FROM photo_pieces WHERE id = ? ORDER BY piece',
      id
    )) {
      bytes.set(new Uint8Array(row.bytes), offset);
      offset += row.bytes.byteLength;
    }

    return bytes.buffer;
  }

  /** Store a photo, or say why not. A photo never changes, so a second copy is ignored. */
  async put(id: string, bytes: ArrayBuffer): Promise<string | null> {
    if (this.find(id)) {
      return null;
    }

    if (bytes.byteLength === 0 || bytes.byteLength > MAX_PHOTO) {
      return 'photo-size';
    }

    const { count, stored } = this.sql
      .exec<{ count: number; stored: number }>(
        `SELECT COUNT(*) AS count,
         COALESCE(SUM(CASE WHEN in_bucket = 0 THEN size END), 0) AS stored FROM photos`
      )
      .one();

    if (count >= MAX_PHOTOS || (!this.bucket && stored + bytes.byteLength > MAX_STORED)) {
      return 'photos-full';
    }

    if (this.bucket) {
      await this.bucket.put(this.key(id), bytes);
    } else {
      for (let start = 0, piece = 0; start < bytes.byteLength; start += PIECE, piece += 1) {
        this.sql.exec(
          'INSERT OR REPLACE INTO photo_pieces (id, piece, bytes) VALUES (?, ?, ?)',
          id,
          piece,
          bytes.slice(start, start + PIECE)
        );
      }
    }

    this.sql.exec(
      'INSERT OR IGNORE INTO photos (id, size, in_bucket) VALUES (?, ?, ?)',
      id,
      bytes.byteLength,
      this.bucket ? 1 : 0
    );

    return null;
  }

  async remove(id: string): Promise<void> {
    const photo = this.find(id);

    this.sql.exec('DELETE FROM photos WHERE id = ?', id);
    this.sql.exec('DELETE FROM photo_pieces WHERE id = ?', id);

    if (photo?.in_bucket) {
      await this.bucket?.delete(this.key(id));
    }
  }

  /** The garage's own storage is cleared by the caller. */
  async removeAll(): Promise<void> {
    const keys = this.ids()
      .filter((id) => this.find(id)?.in_bucket)
      .map((id) => this.key(id));

    for (let start = 0; start < keys.length; start += 1000) {
      await this.bucket?.delete(keys.slice(start, start + 1000));
    }
  }

  private find(id: string): { size: number; in_bucket: number } | undefined {
    return this.sql
      .exec<{ size: number; in_bucket: number }>(
        'SELECT size, in_bucket FROM photos WHERE id = ?',
        id
      )
      .toArray()[0];
  }

  private key(id: string): string {
    return `${this.garageId()}/${id}.jpg`;
  }
}
