import { useState, useCallback } from 'react'
import { useUIStore } from '../stores/ui.store'

interface TranslateState {
  translatedText: string | null
  model: string | null
  isLoading: boolean
  error: string | null
}

export function useTranslate() {
  const setOllamaAvailable = useUIStore((s) => s.setOllamaAvailable)
  const [state, setState] = useState<TranslateState>({
    translatedText: null,
    model: null,
    isLoading: false,
    error: null
  })

  const translateSelection = useCallback(
    async (text: string, context: string = '') => {
      if (!text.trim()) return
      setState({ translatedText: null, model: null, isLoading: true, error: null })
      try {
        const result = await window.api.translateSelection(text, context)
        setState({
          translatedText: result.translatedText,
          model: result.model,
          isLoading: false,
          error: null
        })
        setOllamaAvailable(true)
      } catch (err: any) {
        setState({ translatedText: null, model: null, isLoading: false, error: err.message })
        setOllamaAvailable(false)
      }
    },
    [setOllamaAvailable]
  )

  const clear = useCallback(() => {
    setState({ translatedText: null, model: null, isLoading: false, error: null })
  }, [])

  return { ...state, translateSelection, clear }
}
