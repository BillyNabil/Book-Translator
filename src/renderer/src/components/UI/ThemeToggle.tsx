import { Sun, Moon, Monitor } from 'lucide-react'
import { motion } from 'framer-motion'
import { useUIStore } from '../../stores/ui.store'
import { Tooltip } from './Tooltip'

const icons = {
  dark: Sun,
  light: Moon,
  system: Monitor
} as const

const labels = {
  dark: 'Light mode',
  light: 'System theme',
  system: 'Dark mode'
} as const

export function ThemeToggle() {
  const { theme, toggleTheme } = useUIStore()
  const Icon = icons[theme]

  return (
    <Tooltip content={labels[theme]} side="bottom">
      <button
        onClick={toggleTheme}
        className="h-8 w-8 rounded-md flex items-center justify-center hover:bg-elevated text-text-secondary hover:text-text-primary transition-all duration-150 no-drag"
      >
        <motion.div
          key={theme}
          initial={{ opacity: 0, rotate: -30, scale: 0.8 }}
          animate={{ opacity: 1, rotate: 0, scale: 1 }}
          transition={{ duration: 0.2 }}
        >
          <Icon size={16} />
        </motion.div>
      </button>
    </Tooltip>
  )
}
