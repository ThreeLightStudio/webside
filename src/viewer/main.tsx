import '../styles/tokens.css'
import '../styles/base.css'
import '../ui/ui.css'
import './viewer.css'

import { createRoot } from 'react-dom/client'
import { ViewerPage } from './ViewerPage'

const root = document.getElementById('root')
if (!root) throw new Error('Webside root element not found')

createRoot(root).render(<ViewerPage search={window.location.search} />)
