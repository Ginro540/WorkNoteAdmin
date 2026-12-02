// 印刷用の画面（見積書・勤務表）で使う「印刷・PDF」
import { useEffect } from 'react'

declare global {
  interface Window {
    webkit?: { messageHandlers?: { printPDF?: { postMessage: (v: unknown) => void } } }
  }
}

/** iPad・Mac の専用アプリ（WKWebView）では、アプリ側で PDF を作って共有シートを出す。ブラウザでは印刷の画面を出す */
export function printPDF() {
  const native = window.webkit?.messageHandlers?.printPDF
  if (native) native.postMessage({ fileName: `${document.title}.pdf` })
  else window.print()
}

/** 印刷・PDF のファイル名に使われるページのタイトルを、この画面の間だけ変える */
export function useDocumentTitle(title: string | null) {
  useEffect(() => {
    if (!title) return
    const prev = document.title
    document.title = title
    return () => {
      document.title = prev
    }
  }, [title])
}
