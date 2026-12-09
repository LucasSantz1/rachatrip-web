import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// Ensina o tailwind-merge sobre os estilos de texto do tema (text-body,
// text-subhead…). Sem isso ele os confunde com cores e descarta um dos dois.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        { text: ["large-title", "title1", "title2", "title3", "headline", "body", "callout", "subhead", "footnote", "caption1", "caption2"] },
      ],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
