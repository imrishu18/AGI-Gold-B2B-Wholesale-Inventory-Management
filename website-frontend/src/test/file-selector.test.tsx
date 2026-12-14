import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FileSelector } from '../components/uploads/FileSelector';

describe('FileSelector Validation', () => {
  beforeEach(() => {
    window.URL.createObjectURL = vi.fn(() => 'blob:test');
    window.URL.revokeObjectURL = vi.fn();
  });

  const createFile = (name: string, size: number, type: string) => {
    const file = new File([''], name, { type });
    Object.defineProperty(file, 'size', { value: size });
    return file;
  };

  it('rejects files exceeding max size', async () => {
    const onSelect = vi.fn();
    render(<FileSelector maxSizeMB={1} onSelect={onSelect} />);

    const input = screen.getByLabelText(/Select File/i);
    const largeFile = createFile('big.jpg', 2 * 1024 * 1024, 'image/jpeg');

    fireEvent.change(input, { target: { files: [largeFile] } });
    expect(screen.getByRole('alert')).toHaveTextContent(/too large/i);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('rejects invalid MIME types', async () => {
    const onSelect = vi.fn();
    render(<FileSelector accept={['image/jpeg']} onSelect={onSelect} />);

    const input = screen.getByLabelText(/Select File/i);
    const textFile = createFile('test.txt', 1024, 'text/plain');

    fireEvent.change(input, { target: { files: [textFile] } });
    expect(screen.getByRole('alert')).toHaveTextContent(/not allowed/i);
  });

  it('validates multiple and maxFiles count', async () => {
    const onSelect = vi.fn();
    render(<FileSelector multiple maxFiles={2} onSelect={onSelect} />);

    const input = screen.getByLabelText(/Select Files/i);
    const files = [
      createFile('1.jpg', 1024, 'image/jpeg'),
      createFile('2.jpg', 1024, 'image/jpeg'),
      createFile('3.jpg', 1024, 'image/jpeg'),
    ];

    fireEvent.change(input, { target: { files } });
    expect(screen.getByRole('alert')).toHaveTextContent(/Maximum of 2/i);
  });

  it('allows file removal and preview cleanup', async () => {
    const onSelect = vi.fn();
    render(<FileSelector onSelect={onSelect} />);

    const input = screen.getByLabelText(/Select File/i);
    const file = createFile('test.jpg', 1024, 'image/jpeg');
    fireEvent.change(input, { target: { files: [file] } });

    expect(onSelect).toHaveBeenCalledWith([file]);

    const removeBtn = screen.getByRole('button', { name: /Remove test.jpg/i });
    await fireEvent.click(removeBtn);

    expect(window.URL.revokeObjectURL).toHaveBeenCalled();
    expect(screen.queryByText('test.jpg')).not.toBeInTheDocument();
  });
});
