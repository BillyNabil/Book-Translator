import { Terminal, Download, CheckCircle2, ExternalLink } from 'lucide-react'
import { Modal } from './Modal'
import { Button } from './Button'

interface OllamaSetupProps {
  open: boolean
  onClose: () => void
}

const steps = [
  {
    step: 1,
    title: 'Download Ollama',
    desc: 'Download and install Ollama from the official website.',
    action: () => window.open('https://ollama.com/download', '_blank'),
    actionLabel: 'Download Ollama',
    icon: Download
  },
  {
    step: 2,
    title: 'Pull Translation Model',
    desc: 'Open terminal and run this command to download the TranslateGemma model (~2.7GB):',
    code: 'ollama pull translategemma:4b',
    icon: Terminal
  },
  {
    step: 3,
    title: "You're all set!",
    desc: 'Ollama will start automatically. Come back and enable translation in the reader.',
    icon: CheckCircle2
  }
]

export function OllamaSetup({ open, onClose }: OllamaSetupProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Set up Translation"
      size="md"
      description="BookTranslator uses Ollama to run AI translation locally on your device — private, fast, and free."
    >
      <div className="space-y-3 mt-2">
        {steps.map(({ step, title, desc, code, action, actionLabel, icon: Icon }) => (
          <div key={step} className="flex gap-3 p-3 rounded-lg bg-elevated">
            <div className="mt-0.5 h-6 w-6 rounded-full bg-accent-subtle flex items-center justify-center shrink-0">
              <Icon size={13} className="text-accent" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-text-primary flex items-center gap-2">
                <span className="text-xs text-text-muted shrink-0">Step {step}</span>
                {title}
              </div>
              <div className="text-xs text-text-secondary mt-0.5">{desc}</div>
              {code && (
                <code className="mt-2 block w-full bg-bg text-accent text-xs px-3 py-2 rounded-sm font-mono">
                  {code}
                </code>
              )}
              {action && (
                <Button
                  onClick={action}
                  variant="secondary"
                  size="sm"
                  className="mt-2"
                  icon={<ExternalLink size={12} />}
                >
                  {actionLabel}
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="flex justify-between items-center mt-4 pt-4 border-t border-border">
        <p className="text-xs text-text-muted">
          Recommended: <code className="text-accent">translategemma:4b</code> or{' '}
          <code className="text-accent">qwen3.5:4b</code>
        </p>
        <Button variant="primary" size="sm" onClick={onClose}>
          Got it
        </Button>
      </div>
    </Modal>
  )
}
