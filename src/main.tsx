import './styles/tokens.css'
import './styles/base.css'
import './ui/ui.css'

import { createRoot } from 'react-dom/client'
import { App } from './App'
import type { ChromeSurface } from './types'

const root = document.getElementById('root')
const surface = (document.body.dataset.surface || 'sidepanel') as ChromeSurface

if (!root) {
  throw new Error('Webside root element not found')
}

createRoot(root).render(<App surface={surface} />)
