// 写真を送る前に縮めるときの設定。マイノートの写真（photo-upload.ts・my-notes/new）で使う。
// （お知らせの画像は、2026年12月に職員アプリへ移した。職員アプリは src/lib/news-image-upload.ts）
// herb-garden 版はここだけ { maxSizeMB: 2, maxWidthOrHeight: 1920 } になっている。
export const COMPRESSION_OPTIONS = { maxSizeMB: 1, maxWidthOrHeight: 1200, useWebWorker: true }
