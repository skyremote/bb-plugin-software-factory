import type { Activity } from './shared';
import type { BackgroundWork } from './backend/background';

export const backgroundLabel = (work: BackgroundWork) => [
  work.agents ? work.agents + (work.agents === 1 ? ' agent' : ' agents') : '',
  work.commands ? work.commands + (work.commands === 1 ? ' command' : ' commands') : '',
  work.workflows ? work.workflows + (work.workflows === 1 ? ' workflow' : ' workflows') : '',
].filter(Boolean).join(' · ');

const labels: Record<Activity["kind"], readonly [string, string]> = {
  commandExecution: ['Running a command', 'Command finished'],
  toolCall: ['Using a tool', 'Tool call finished'],
  imageView: ['Viewing an image', 'Image viewed'],
  webSearch: ['Searching the web', 'Search finished'],
  fileChange: ['Editing files', 'Files updated'],
  delegation: ['Delegating work', 'An agent returned'],
  agentMessage: ['Writing a reply', 'Reply recorded'],
};
export function activityLabel(item?: Activity) {
  return item ? labels[item.kind]?.[item.ended ? 1 : 0] ?? '' : '';
}
// Keep the full label in the tooltip and detail view.
export function shortMachine(name: string) {
  return /\bM\d{1,2}(?:\s+(?:Ultra|Max|Pro))?\b(?=.*Mac\b|.*MacBook)/i.exec(name)?.[0] ?? name;
}
