import type { Plant } from "@/types/database"

// 植物の検索と、同じ名前の株のまとめ方（C #96）。ハーブ一覧とホームの検索結果の両方がここを使う。
// 以前は2つの画面がそれぞれ別の判定を持っていたため、同じ植物が一覧では1件、ホームでは9件に見えた。
// 判定をここ1か所に置くこと。画面の側に同じ処理を書き直さない。
//
// 順番は「先に株ごとに絞り込み → あとで名前をまとめる」（C #81・a5f193e）。

type SearchablePlant = Pick<Plant, "name" | "category" | "herb_use" | "scent">

/**
 * 検索語に当てはまるか。名前・分類・用途・香りのどれかに含まれていればよい。大文字と小文字は区別しない。
 * 検索語が空なら、すべて当てはまる。
 */
export function matchesSearch(plant: SearchablePlant, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return (
    plant.name.toLowerCase().includes(q) ||
    (!!plant.category && plant.category.toLowerCase().includes(q)) ||
    (!!plant.herb_use && plant.herb_use.toLowerCase().includes(q)) ||
    (!!plant.scent && plant.scent.toLowerCase().includes(q))
  )
}

export interface PlantGroup<P> {
  /** カードや行に出す1株。開く詳細もこの株 */
  plant: P
  /** 当てはまった株のエリア（重複なし・A→Z） */
  areas: string[]
}

type GroupablePlant = Pick<Plant, "id" | "name" | "area" | "plant_no">

// 代表の株の選び方：エリアが若い → 番号が若い（無いものは後ろ）→ id。
// ハーブ一覧（エリア順・名前順で読み込む）でもホーム（登録の新しい順で読み込む）でも、
// 同じ名前なら同じ株が選ばれるように、読み込んだ順番には頼らない
function isBetterRepresentative(a: GroupablePlant, b: GroupablePlant): boolean {
  if (a.area !== b.area) return a.area < b.area
  const an = a.plant_no ?? Number.POSITIVE_INFINITY
  const bn = b.plant_no ?? Number.POSITIVE_INFINITY
  if (an !== bn) return an < bn
  return String(a.id) < String(b.id)
}

/**
 * 絞り込んだあとの株を、名前ごとに1つにまとめる。並び順は、それぞれの名前が最初に出てきた順のまま。
 * 渡す前に絞り込みを済ませておくこと（先にまとめると、まとめる段階で落ちた株がどの絞り込みでも出てこなくなる）
 */
export function groupByName<P extends GroupablePlant>(plants: P[]): PlantGroup<P>[] {
  const groups = new Map<string, { plant: P; areas: Set<string> }>()
  for (const p of plants) {
    const g = groups.get(p.name)
    if (!g) {
      groups.set(p.name, { plant: p, areas: new Set([p.area]) })
      continue
    }
    g.areas.add(p.area)
    if (isBetterRepresentative(p, g.plant)) g.plant = p
  }
  return [...groups.values()].map((g) => ({ plant: g.plant, areas: [...g.areas].sort() }))
}

/** エリア順・名前順に並べたコピー（ホームの検索結果を、ハーブ一覧と同じ並びにするため） */
export function sortByAreaAndName<P extends Pick<Plant, "area" | "name">>(plants: P[]): P[] {
  return [...plants].sort((a, b) => {
    if (a.area !== b.area) return a.area < b.area ? -1 : 1
    return a.name.localeCompare(b.name, "ja")
  })
}
