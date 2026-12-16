import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../App.js';

describe('App smoke test', () => {
  it('renders the application heading and supported providers', () => {
    render(<App />);

    expect(
      screen.getByRole('heading', { name: /Meterline — LLM Cost Optimizer/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('openai')).toBeInTheDocument();
    expect(screen.getByText('anthropic')).toBeInTheDocument();
    expect(screen.getByText('google')).toBeInTheDocument();
    expect(screen.getByText('mistral')).toBeInTheDocument();
    expect(screen.getByText('deepseek')).toBeInTheDocument();
    expect(screen.getByText('together')).toBeInTheDocument();
  });
});
