import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { axe, toHaveNoViolations } from 'jest-axe'
import Input from '../Input'

expect.extend(toHaveNoViolations)

describe('Input', () => {
  it('renders with basic props', () => {
    render(<Input placeholder="Enter text" />)
    const input = screen.getByPlaceholderText('Enter text')
    expect(input).toBeInTheDocument()
  })

  it('renders with label', () => {
    render(<Input label="Email Address" />)
    expect(screen.getByLabelText('Email Address')).toBeInTheDocument()
    expect(screen.getByText('Email Address')).toBeInTheDocument()
  })

  it('shows error state', () => {
    render(<Input label="Email" error="Email is required" />)
    const input = screen.getByLabelText('Email')
    expect(input).toHaveClass('border-red-300')
    expect(screen.getByText('Email is required')).toBeInTheDocument()
  })

  it('shows helper text', () => {
    render(<Input helperText="Enter your email address" />)
    expect(screen.getByText('Enter your email address')).toBeInTheDocument()
  })

  it('prioritizes error over helper text', () => {
    render(
      <Input 
        helperText="Helper text" 
        error="Error message" 
      />
    )
    expect(screen.getByText('Error message')).toBeInTheDocument()
    expect(screen.queryByText('Helper text')).not.toBeInTheDocument()
  })

  it('handles value changes', () => {
    const handleChange = vi.fn()
    render(<Input onChange={handleChange} />)
    
    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: 'test value' } })
    
    expect(handleChange).toHaveBeenCalledTimes(1)
    expect(handleChange).toHaveBeenCalledWith(expect.objectContaining({
      target: expect.objectContaining({ value: 'test value' })
    }))
  })

  it('supports different input types', () => {
    const { rerender } = render(<Input type="email" />)
    expect(screen.getByRole('textbox')).toHaveAttribute('type', 'email')

    rerender(<Input type="password" />)
    expect(screen.getByLabelText(/password/i)).toHaveAttribute('type', 'password')
  })

  it('should not have accessibility violations', async () => {
    const { container } = render(
      <Input label="Accessible Input" placeholder="Enter text" />
    )
    const results = await axe(container)
    expect(results).toHaveNoViolations()
  })

  it('should not have accessibility violations with error', async () => {
    const { container } = render(
      <Input 
        label="Email" 
        error="Email is required" 
        placeholder="Enter email" 
      />
    )
    const results = await axe(container)
    expect(results).toHaveNoViolations()
  })

  it('supports forwarded ref', () => {
    const ref = React.createRef<HTMLInputElement>()
    render(<Input ref={ref} />)
    expect(ref.current).toBeInstanceOf(HTMLInputElement)
  })
})