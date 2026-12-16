import '@fontsource/instrument-sans/400.css'
import '@fontsource/instrument-sans/500.css'
import '@fontsource/instrument-sans/600.css'
import '@fontsource/instrument-sans/700.css'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/600.css'
import './index.css'

import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { Toaster } from 'sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { makeQueryClient } from '@/lib/queries'
import App from './App'

const queryClient = makeQueryClient()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      {/* No transitions: the search boxes take their value from the address, and a controlled input
          updated in a transition can lose keystrokes. */}
      <BrowserRouter useTransitions={false}>
        <TooltipProvider delayDuration={300}>
          <App />
          <Toaster
            position="bottom-right"
            offset={24}
            toastOptions={{
              className: 'accountable-toast',
              style: { fontFamily: 'var(--font-sans)', fontSize: '14px', color: '#073b4c', borderRadius: '12px' },
            }}
          />
        </TooltipProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
