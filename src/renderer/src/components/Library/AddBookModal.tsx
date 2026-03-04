import { useState } from 'react'
import { FolderOpen, Link, Copy } from 'lucide-react'
import { Modal } from '../UI/Modal'
import { Button } from '../UI/Button'
import { cn } from '../../utils/cn'
import { useLibraryStore } from '../../stores/library.store'

interface AddBookModalProps {
  open: boolean
  onClose: () => void
}

export function AddBookModal({ open, onClose }: AddBookModalProps) {
  const { addBooks } = useLibraryStore()
  const [mode, setMode] = useState<'copy' | 'link'>('copy')
  const [isAdding, setIsAdding] = useState(false)

  async function handleBrowse() {
    const files = await window.api.openFileDialog()
    if (!files.length) return
    setIsAdding(true)
    try {
      await addBooks(files, mode)
      onClose()
    } finally {
      setIsAdding(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add Books"
      description="Select PDF or EPUB files to add to your library."
    >
      {/* Storage mode */}
      <div className="mb-5">
        <p className="text-xs font-medium text-text-muted uppercase tracking-wide mb-2">
          Storage Mode
        </p>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              {
                value: 'copy',
                label: 'Copy to library',
                desc: 'Files are copied to app folder',
                icon: Copy
              },
              { value: 'link', label: 'Keep original', desc: 'Link to files on disk', icon: Link }
            ] as const
          ).map(({ value, label, desc, icon: Icon }) => (
            <button
              key={value}
              onClick={() => setMode(value)}
              className={cn(
                'flex flex-col gap-1 p-3 rounded-md border text-left transition-all no-drag',
                mode === value
                  ? 'border-accent bg-accent-subtle text-text-primary'
                  : 'border-border bg-elevated text-text-secondary hover:border-[var(--color-text-muted)]'
              )}
            >
              <div className="flex items-center gap-2">
                <Icon size={13} className={mode === value ? 'text-accent' : ''} />
                <span className="text-sm font-medium">{label}</span>
              </div>
              <span className="text-xs opacity-70">{desc}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex gap-2">
        <Button variant="ghost" size="md" onClick={onClose} className="flex-1">
          Cancel
        </Button>
        <Button
          variant="primary"
          size="md"
          onClick={handleBrowse}
          loading={isAdding}
          icon={<FolderOpen size={15} />}
          className="flex-1"
        >
          Browse Files
        </Button>
      </div>
    </Modal>
  )
}
