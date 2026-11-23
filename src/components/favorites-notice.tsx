"use client"

import { useEffect } from "react"
import { X } from "lucide-react"
import { clearFavoritesNotice, useFavoritesNotice } from "@/hooks/useFavorites"

// お気に入りの保存・読み込みに失敗したときだけ、画面の下に短く出す文言（C #96）。
// 失敗を黙って捨てないため。6秒で消える。ふだんは何も出さない
export default function FavoritesNotice() {
  const notice = useFavoritesNotice()

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(clearFavoritesNotice, 6000)
    return () => clearTimeout(timer)
  }, [notice])

  if (!notice) return null
  return (
    <div
      role="alert"
      className="fixed left-4 right-4 bottom-24 z-50 mx-auto max-w-md rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800 shadow-lg flex items-start gap-2"
    >
      <span className="flex-1">{notice.text}</span>
      <button type="button" onClick={clearFavoritesNotice} aria-label="閉じる" className="shrink-0">
        <X size={16} />
      </button>
    </div>
  )
}
