"use client"

import { Heart } from "lucide-react"
import { useFavorites } from "@/hooks/useFavorites"

interface Props {
  /**
   * 植物の名前。お気に入りは名前で持つので、同じ名前の株はどれを押しても同じハート（C #81・#96）。
   *   点灯 … その名前がお気に入りなら点灯
   *   押す … 消えていれば足す／点灯していれば外す
   */
  plantName: string
  variant?: "light" | "dark"
  size?: number
  className?: string
}

/**
 * ハーブのお気に入りトグルボタン。画像に重ねて使用する想定のため、
 * 親要素がLinkの場合でもタップがカード遷移に伝播しないようstopPropagationする。
 * 押したらすぐ塗り、裏で保存する。失敗したら元に戻り、favorites-notice.tsx が短い文言を出す。
 */
export default function FavoriteButton({
  plantName,
  variant = "light",
  size = 18,
  className = "",
}: Props) {
  const { isFavorite, addFavorite, removeFavorite } = useFavorites()
  const active = isFavorite(plantName)

  const baseStyle =
    variant === "dark"
      ? "bg-black/30 backdrop-blur-sm"
      : "bg-white/90 backdrop-blur-sm shadow-sm"

  const iconColor = active
    ? "text-rose-500"
    : variant === "dark"
      ? "text-white"
      : "text-herb-text-secondary"

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        if (active) void removeFavorite(plantName)
        else void addFavorite(plantName)
      }}
      aria-label={active ? "お気に入りから削除" : "お気に入りに追加"}
      aria-pressed={active}
      className={`w-10 h-10 rounded-full flex items-center justify-center active:scale-90 transition-transform ${baseStyle} ${className}`}
    >
      <Heart
        size={size}
        className={iconColor}
        fill={active ? "currentColor" : "none"}
        strokeWidth={2}
      />
    </button>
  )
}
