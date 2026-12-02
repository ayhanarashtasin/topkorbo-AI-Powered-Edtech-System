import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import LiveClassRoom from './LiveClassRoom';

const liveKit = vi.hoisted(() => ({
  room: { on: vi.fn(), off: vi.fn() },
  localParticipant: { identity: 'student:test' },
  transcriptions: []
}));

vi.mock('@livekit/components-react', async (importOriginal) => ({
  ...await importOriginal(),
  LiveKitRoom: ({ children }) => children,
  RoomAudioRenderer: () => null,
  useAudioPlayback: () => ({ canPlayAudio: false, startAudio: vi.fn() }),
  useConnectionState: () => 'connected',
  useLocalParticipant: () => ({ localParticipant: liveKit.localParticipant }),
  useParticipants: () => [liveKit.localParticipant],
  useRoomContext: () => liveKit.room,
  useTracks: () => [],
  useTranscriptions: () => liveKit.transcriptions
}));

it('shows streamed captions on demand and exposes the toggle state', () => {
  const room = <LiveClassRoom connect mode="student" sessionTitle="Mechanics" />;
  const { rerender } = render(room);
  const captions = screen.getByRole('button', { name: 'Captions', pressed: false });
  fireEvent.click(captions);

  expect(captions).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('status', { name: 'Live captions' })).toHaveTextContent('Captions will appear');

  liveKit.transcriptions = [{ text: 'Balanced forces add to zero.' }];
  rerender(<LiveClassRoom connect mode="student" sessionTitle="Mechanics" />);
  expect(screen.getByRole('status', { name: 'Live captions' })).toHaveTextContent('Balanced forces add to zero.');

  fireEvent.click(captions);
  expect(screen.queryByRole('status', { name: 'Live captions' })).toBeNull();
  liveKit.transcriptions = [];
});
