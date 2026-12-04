import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DecisionMemoryPanel } from '@/components/memory/memory-panel';
import { useProjectStore } from '@/stores/project-store';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/memory',
}));

describe('UI Components & DecisionMemoryPanel', () => {
  it('renders Button and Badge variants cleanly', () => {
    render(
      <div>
        <Button variant="primary">Run Agent</Button>
        <Badge variant="success">accepted</Badge>
      </div>,
    );
    expect(screen.getByRole('button', { name: 'Run Agent' })).toBeInTheDocument();
    expect(screen.getByText('accepted')).toBeInTheDocument();
  });

  it('creates and renders a Decision Memory record in DecisionMemoryPanel', async () => {
    await useProjectStore.getState().createProjectFromTemplate('UI Test Project', 'blank-ts');
    render(<DecisionMemoryPanel />);

    fireEvent.click(screen.getByRole('button', { name: /Add/i }));
    fireEvent.change(screen.getByPlaceholderText(/Decision title/i), {
      target: { value: 'Use Vitest for unit tests' },
    });
    fireEvent.change(screen.getByPlaceholderText(/What was decided/i), {
      target: { value: 'Run unit tests with Vitest and RTL' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Decision/i }));

    await waitFor(() => {
      expect(screen.getByText('Use Vitest for unit tests')).toBeInTheDocument();
    });
  });
});
