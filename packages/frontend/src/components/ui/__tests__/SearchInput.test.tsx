import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe, toHaveNoViolations } from 'jest-axe'
import SearchInput from '../SearchInput'

expect.extend(toHaveNoViolations)

describe('SearchInput', () => {
  const mockOnChange = vi.fn()
  const mockOnSearch = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders with default props', () => {
    render(<SearchInput onChange={mockOnChange} />)
    
    const input = screen.getByRole('textbox')
    expect(input).toBeInTheDocument()
    expect(input).toHaveAttribute('placeholder', 'Search...')
    
    const searchIcon = screen.getByRole('textbox').parentElement?.querySelector('svg')
    expect(searchIcon).toBeInTheDocument()
  })

  it('renders with custom placeholder', () => {
    render(<SearchInput placeholder="Search customers..." onChange={mockOnChange} />)
    
    const input = screen.getByRole('textbox')
    expect(input).toHaveAttribute('placeholder', 'Search customers...')
  })

  it('displays initial value', () => {
    render(<SearchInput value="initial value" onChange={mockOnChange} />)
    
    const input = screen.getByRole('textbox')
    expect(input).toHaveValue('initial value')
  })

  it('calls onChange when typing', async () => {
    const user = userEvent.setup()
    render(<SearchInput onChange={mockOnChange} />)
    
    const input = screen.getByRole('textbox')
    await user.type(input, 'test query')
    
    await waitFor(() => {
      expect(mockOnChange).toHaveBeenCalledWith('test query')
    })
  })

  it('debounces onChange calls', async () => {
    const user = userEvent.setup()
    render(<SearchInput onChange={mockOnChange} debounceMs={100} />)
    
    const input = screen.getByRole('textbox')
    await user.type(input, 'test')
    
    // Should not call immediately
    expect(mockOnChange).not.toHaveBeenCalled()
    
    // Should call after debounce delay
    await waitFor(() => {
      expect(mockOnChange).toHaveBeenCalledWith('test')
    }, { timeout: 200 })
  })

  it('calls onSearch when provided', async () => {
    const user = userEvent.setup()
    render(<SearchInput onChange={mockOnChange} onSearch={mockOnSearch} />)
    
    const input = screen.getByRole('textbox')
    await user.type(input, 'search term')
    
    await waitFor(() => {
      expect(mockOnSearch).toHaveBeenCalledWith('search term')
    })
  })

  it('shows clear button when input has value', async () => {
    const user = userEvent.setup()
    render(<SearchInput onChange={mockOnChange} />)
    
    const input = screen.getByRole('textbox')
    
    // Initially no clear button
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    
    // Type something
    await user.type(input, 'test')
    
    // Clear button should appear
    await waitFor(() => {
      const clearButton = screen.getByRole('button')
      expect(clearButton).toBeInTheDocument()
    })
  })

  it('clears input when clear button is clicked', async () => {
    const user = userEvent.setup()
    render(<SearchInput value="initial" onChange={mockOnChange} />)
    
    const clearButton = screen.getByRole('button')
    await user.click(clearButton)
    
    expect(mockOnChange).toHaveBeenCalledWith('')
  })

  it('calls onSearch with empty string when cleared', async () => {
    const user = userEvent.setup()
    render(<SearchInput value="initial" onChange={mockOnChange} onSearch={mockOnSearch} />)
    
    const clearButton = screen.getByRole('button')
    await user.click(clearButton)
    
    expect(mockOnSearch).toHaveBeenCalledWith('')
  })

  it('shows loading spinner when loading', () => {
    render(<SearchInput loading onChange={mockOnChange} />)
    
    const spinner = screen.getByRole('textbox').parentElement?.querySelector('.animate-spin')
    expect(spinner).toBeInTheDocument()
  })

  it('shows search button when showSearchButton is true', () => {
    render(<SearchInput showSearchButton onChange={mockOnChange} />)
    
    const searchButton = screen.getByRole('button', { name: /search/i })
    expect(searchButton).toBeInTheDocument()
  })

  it('submits form when search button is clicked', async () => {
    const user = userEvent.setup()
    render(<SearchInput showSearchButton value="test query" onChange={mockOnChange} onSearch={mockOnSearch} />)
    
    const searchButton = screen.getByRole('button', { name: /search/i })
    await user.click(searchButton)
    
    expect(mockOnSearch).toHaveBeenCalledWith('test query')
  })

  it('submits form when Enter is pressed', async () => {
    const user = userEvent.setup()
    render(<SearchInput value="test query" onChange={mockOnChange} onSearch={mockOnSearch} />)
    
    const input = screen.getByRole('textbox')
    await user.type(input, '{enter}')
    
    expect(mockOnSearch).toHaveBeenCalledWith('test query')
  })

  it('supports custom className', () => {
    render(<SearchInput className="custom-class" onChange={mockOnChange} />)
    
    const form = screen.getByRole('textbox').closest('form')
    expect(form).toHaveClass('custom-class')
  })

  it('should not have accessibility violations', async () => {
    const { container } = render(<SearchInput onChange={mockOnChange} />)
    const results = await axe(container)
    expect(results).toHaveNoViolations()
  })

  it('should not have accessibility violations with search button', async () => {
    const { container } = render(<SearchInput showSearchButton onChange={mockOnChange} />)
    const results = await axe(container)
    expect(results).toHaveNoViolations()
  })

  it('should not have accessibility violations when loading', async () => {
    const { container } = render(<SearchInput loading onChange={mockOnChange} />)
    const results = await axe(container)
    expect(results).toHaveNoViolations()
  })

  it('updates local value when prop value changes', () => {
    const { rerender } = render(<SearchInput value="initial" onChange={mockOnChange} />)
    
    const input = screen.getByRole('textbox')
    expect(input).toHaveValue('initial')
    
    rerender(<SearchInput value="updated" onChange={mockOnChange} />)
    expect(input).toHaveValue('updated')
  })

  it('handles rapid typing correctly', async () => {
    const user = userEvent.setup()
    render(<SearchInput onChange={mockOnChange} debounceMs={50} />)
    
    const input = screen.getByRole('textbox')
    
    // Type rapidly
    await user.type(input, 'a')
    await user.type(input, 'b')
    await user.type(input, 'c')
    
    // Should only call onChange once with final value after debounce
    await waitFor(() => {
      expect(mockOnChange).toHaveBeenCalledWith('abc')
    }, { timeout: 100 })
    
    // Should not have been called multiple times
    expect(mockOnChange).toHaveBeenCalledTimes(1)
  })
})