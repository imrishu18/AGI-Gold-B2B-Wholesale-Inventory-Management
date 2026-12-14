import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import App from '../app/App';

describe('App Minimal Setup', () => {
  it('renders the Login screen by default (unauthenticated)', async () => {
    render(<App />);
    expect(await screen.findByText('Admin Portal')).toBeInTheDocument();
  });
});
