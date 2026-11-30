/**
 * @vitest-environment jsdom
 */
import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import { MantineProvider } from '@mantine/core'
import MessageBubble from '@/app/(main)/studio/_components/MessageBubble'
import WorkspaceTurnCard from '@/app/(main)/studio/workspaces/_components/WorkspaceTurnCard'

// Mantine reads the color scheme via matchMedia, which jsdom lacks.
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
})

const wrapper = MantineProvider

describe('inline @mentions render as distinct pills', () => {
  it('MessageBubble pills @user in assistant markdown', () => {
    const { container } = render(
      <MessageBubble message={{ id: 'm1', role: 'assistant', content: '@user Which file holds the checkout flow?' }} />,
      { wrapper },
    )
    const pill = container.querySelector('[data-mention="user"]')
    expect(pill).not.toBeNull()
    expect(pill?.textContent).toBe('@user')
  })

  it('MessageBubble pills @user in plain user bubbles', () => {
    const { container } = render(
      <MessageBubble message={{ id: 'm2', role: 'user', content: 'hi @the-builder fix it' }} />,
      { wrapper },
    )
    expect(container.querySelector('[data-mention="the-builder"]')).not.toBeNull()
  })

  it('WorkspaceTurnCard pills @user and keeps the amber card ring', () => {
    const { container } = render(
      <WorkspaceTurnCard memberId="the-tester" content="@user Which runner — jest/pyTest?" turnIndex={0} />,
      { wrapper },
    )
    expect(container.querySelector('[data-mention="user"]')).not.toBeNull()
    expect(container.querySelector('.ring-amber-500\\/40')).not.toBeNull()
  })

  it('does not pill emails or code', () => {
    const { container } = render(
      <MessageBubble
        message={{ id: 'm3', role: 'assistant', content: 'mail foo@bar.com\n\n`@user in code`' }}
      />,
      { wrapper },
    )
    expect(container.querySelector('[data-mention]')).toBeNull()
  })

  it('pills mentions after punctuation and keeps original case', () => {
    const { container } = render(
      <MessageBubble message={{ id: 'm4', role: 'assistant', content: '(@User?) ping @the-Builder!' }} />,
      { wrapper },
    )
    const pills = container.querySelectorAll('[data-mention]')
    expect(pills).toHaveLength(2)
    expect(pills[0].textContent).toBe('@User')
    expect(pills[1].textContent).toBe('@the-Builder')
  })
})
