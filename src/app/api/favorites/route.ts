import { NextRequest, NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { getSupabaseAdmin } from "@/lib/supabase-admin"

export const dynamic = "force-dynamic"

// お気に入り（C #96）。会員ごとに、植物の名前で持つ（表 user_favorites。主キーは user_id と plant_name の組）。
//
// ・3つの口すべての先頭で getSession() を確かめ、ログインしていなければ 401（proxy.ts ではこのパスを
//   公開パスにしてあるので、ここが唯一の守り。1つでも抜くと誰でも叩ける口になる）
// ・user_id は必ず証から取る。本文やクエリでは受け取らない
// ・「まるごと置き換える」口は作らない。古い画面や通信の失敗で空の配列が届くと、全部消えてしまうため。
//   足す・消すの1件ずつだけ
// ・植物が存在しない名前でも受け付ける（名前で持つので、株が消えてもお気に入りは残る。害は無い）
// ・proxy.ts の公開パスは前方一致なので、/api/favorites で始まる別の口を作らないこと

const TABLE = "user_favorites"
const MAX_NAME_LENGTH = 100

function readName(value: unknown): string | null {
  if (typeof value !== "string") return null
  const name = value.trim()
  if (!name || name.length > MAX_NAME_LENGTH) return null
  return name
}

/** GET /api/favorites — その人のお気に入りの名前（登録の古い順） */
export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }
  const { data, error } = await getSupabaseAdmin()
    .from(TABLE)
    .select("plant_name")
    .eq("user_id", session.userId)
    .order("created_at", { ascending: true })
  if (error) {
    console.error("[favorites] 読み込みに失敗しました", error)
    return NextResponse.json({ error: "お気に入りを読み込めませんでした" }, { status: 500 })
  }
  return NextResponse.json({
    favorites: (data ?? []).map((r) => r.plant_name as string),
    // 一度だけの移行の印を、利用者ごとに分けるため（本人の id だけを返す）
    userId: session.userId,
  })
}

/** POST /api/favorites — 1件足す。本文 { plantName }。すでにあれば何もしない */
export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "リクエストの形式が不正です" }, { status: 400 })
  }
  const name = readName((body as { plantName?: unknown } | null)?.plantName)
  if (!name) {
    return NextResponse.json({ error: "植物の名前が正しくありません" }, { status: 400 })
  }
  const { error } = await getSupabaseAdmin()
    .from(TABLE)
    .upsert({ user_id: session.userId, plant_name: name }, { onConflict: "user_id,plant_name", ignoreDuplicates: true })
  if (error) {
    console.error("[favorites] 追加に失敗しました", error)
    return NextResponse.json({ error: "お気に入りを保存できませんでした" }, { status: 500 })
  }
  return NextResponse.json({ success: true })
}

/** DELETE /api/favorites — 1件消す。本文 { plantName } またはクエリ ?plantName= */
export async function DELETE(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }
  let name = readName(request.nextUrl.searchParams.get("plantName"))
  if (!name) {
    try {
      const body = await request.json()
      name = readName((body as { plantName?: unknown } | null)?.plantName)
    } catch {
      // 本文が無い・壊れている
    }
  }
  if (!name) {
    return NextResponse.json({ error: "植物の名前が正しくありません" }, { status: 400 })
  }
  const { error } = await getSupabaseAdmin()
    .from(TABLE)
    .delete()
    .eq("user_id", session.userId)
    .eq("plant_name", name)
  if (error) {
    console.error("[favorites] 削除に失敗しました", error)
    return NextResponse.json({ error: "お気に入りを保存できませんでした" }, { status: 500 })
  }
  return NextResponse.json({ success: true })
}
