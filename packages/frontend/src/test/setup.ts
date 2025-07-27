import '@testing-library/jest-dom'
import { configure } from '@axe-core/react'

// Configure axe for accessibility testing
if (process.env.NODE_ENV !== 'production') {
  configure({
    rules: [
      {
        id: 'color-contrast',
        enabled: true,
      },
    ],
  })
}