"use client"

import { useCallback, useSyncExternalStore } from "react"
import { fetchPlants } from "@/lib/plants-api"

// お気に入り（C #96）。会員ごとにサーバー（/api/favorites・表 user_favorites）へ、植物の「名前」で保存する。
// 以前は端末のブラウザ（localStorage）にだけ株の id で保存していたため、機種変更やブラウザの
// データ削除、別の端末では消えていた。
//
// ・押したらすぐ塗り（先に画面を変える）、裏で保存する。失敗したら元に戻し、短い文言を出す
//   （favorites-notice.tsx。失敗を黙って捨てない）
// ・ページ内の複数のハートで状態を共有する（useSyncExternalStore）。SSR では空にして、ちらつきを防ぐ
// ・画面を開くたび（最初のハートが現れたとき）にサーバーから読み直す。ログアウトして別の人が
//   ログインしても、前の人のお気に入りが残らないように
//
// 一度だけの移行：以前 localStorage（herb_visitor_favorites。株の id の配列）に入っていたお気に入りを、
// 名前に読み替えてサーバーに足す。足すだけで、サーバーにあって localStorage に無いものは消さない。
// 済んだ印は利用者ごと（favorites_migrated_v1_<利用者の id>）。1つのブラウザを2人で使っていても、
// 後からログインした人の分も移る（「余分に増える」より「黙って消える」ほうが悪い、という判断）。
// localStorage の中身は消さない（切り戻しのために残す）。失敗しても画面は壊さず、次の読み込みでやり直す。

const LEGACY_STORAGE_KEY = "herb_visitor_favorites"
const MIGRATED_KEY_PREFIX = "favorites_migrated_v1_"

export const FAVORITE_SAVE_ERROR = "お気に入りを保存できませんでした。通信の状態を確かめて、もう一度お試しください。"
export const FAVORITE_LOAD_ERROR = "お気に入りを読み込めませんでした。画面を開き直してください。"

const EMPTY: string[] = []

let names: string[] = EMPTY
const listeners = new Set<() => void>()

// 失敗の文言（favorites-notice.tsx が出す）
let notice: { text: string; at: number } | null = null
const noticeListeners = new Set<() => void>()

function emit() {
  listeners.forEach((l) => l())
}

function showNotice(text: string) {
  notice = { text, at: Date.now() }
  noticeListeners.forEach((l) => l())
}

export function clearFavoritesNotice() {
  notice = null
  noticeListeners.forEach((l) => l())
}

async function loadFromServer() {
  try {
    const res = await fetch("/api/favorites", { cache: "no-store" })
    if (!res.ok) throw new Error(`GET /api/favorites ${res.status}`)
    const json = (await res.json()) as { favorites?: unknown; userId?: unknown }
    const list = Array.isArray(json.favorites) ? json.favorites.filter((v): v is string => typeof v === "string") : []
    names = list
    emit()
    if (typeof json.userId === "string") void migrateLegacy(json.userId)
  } catch (err) {
    console.error("[favorites] 読み込みに失敗しました", err)
    showNotice(FAVORITE_LOAD_ERROR)
  }
}

function readLegacyIds(): string[] {
  try {
    const raw = localStorage.getItem(LEGACY_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed)
      ? parsed.filter((v) => typeof v === "string" || typeof v === "number").map(String)
      : []
  } catch {
    return []
  }
}

function isMigrated(userId: string): boolean {
  try {
    return localStorage.getItem(MIGRATED_KEY_PREFIX + userId) === "1"
  } catch {
    // localStorage が使えない環境では、移すものも無い
    return true
  }
}

function markMigrated(userId: string) {
  try {
    localStorage.setItem(MIGRATED_KEY_PREFIX + userId, "1")
  } catch {
    // 印を立てられなくても、次に足すのは同じ名前（サーバー側で二重にはならない）
  }
}

let migrating = false
async function migrateLegacy(userId: string) {
  if (migrating || isMigrated(userId)) return
  const ids = readLegacyIds()
  if (ids.length === 0) {
    markMigrated(userId)
    return
  }
  migrating = true
  try {
    // 株の id を名前に読み替える。読み替えられない id（株が消された）は飛ばす
    const plants = await fetchPlants({ order: "area_name" })
    const nameById = new Map(plants.map((p) => [String(p.id), p.name]))
    const toAdd = [...new Set(ids.map((id) => nameById.get(id)).filter((n): n is string => !!n))].filter(
      (n) => !names.includes(n)
    )
    for (const name of toAdd) {
      const res = await fetch("/api/favorites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plantName: name }),
      })
      if (!res.ok) throw new Error(`POST /api/favorites ${res.status}`)
      if (!names.includes(name)) {
        names = [...names, name]
        emit()
      }
    }
    markMigrated(userId)
  } catch (err) {
    // 画面は壊さない。印を立てないので、次の読み込みでやり直す（足すのは同じ名前なので二重にはならない）
    console.error("[favorites] 端末に残っていたお気に入りの移行に失敗しました。次の読み込みでやり直します", err)
  } finally {
    migrating = false
  }
}

function subscribe(listener: () => void) {
  const first = listeners.size === 0
  listeners.add(listener)
  if (first) void loadFromServer()
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot() {
  return names
}

function getServerSnapshot() {
  return EMPTY
}

async function send(method: "POST" | "DELETE", name: string): Promise<boolean> {
  try {
    const res = await fetch("/api/favorites", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plantName: name }),
    })
    if (!res.ok) throw new Error(`${method} /api/favorites ${res.status}`)
    return true
  } catch (err) {
    console.error(`[favorites] ${method === "POST" ? "追加" : "削除"}に失敗しました（${name}）`, err)
    return false
  }
}

async function addFavorite(name: string) {
  if (names.includes(name)) return
  names = [...names, name]
  emit()
  if (!(await send("POST", name))) {
    names = names.filter((n) => n !== name)
    emit()
    showNotice(FAVORITE_SAVE_ERROR)
  }
}

async function removeFavorite(name: string) {
  if (!names.includes(name)) return
  names = names.filter((n) => n !== name)
  emit()
  if (!(await send("DELETE", name))) {
    // 消すのに失敗したら、点灯に戻す
    if (!names.includes(name)) names = [...names, name]
    emit()
    showNotice(FAVORITE_SAVE_ERROR)
  }
}

/**
 * お気に入り（植物の名前）。同じ名前の株はまとめて1つのお気に入り。
 * サーバーから読めるまでは、ハートは消えた状態で出る。
 */
export function useFavorites() {
  const favoriteNames = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  const isFavorite = useCallback((name: string) => favoriteNames.includes(name), [favoriteNames])
  return { favoriteNames, isFavorite, addFavorite, removeFavorite }
}

function subscribeNotice(listener: () => void) {
  noticeListeners.add(listener)
  return () => {
    noticeListeners.delete(listener)
  }
}

/** いま出すべき失敗の文言（無ければ null） */
export function useFavoritesNotice() {
  return useSyncExternalStore(
    subscribeNotice,
    () => notice,
    () => null
  )
}
