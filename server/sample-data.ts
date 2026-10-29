// These examples are fictional. Nothing is connected to the robot yet.
export const crashes = [
  {
    id: 'demo-crash-1',
    platform: 'Android',
    message: 'Robot connection timed out',
    stackTrace: 'SocketTimeoutException: Read timed out\n    at RobotClient.sendCommand(RobotClient.kt:42)',
    createdAt: '2026-10-29T02:15:00.000Z',
  },
  {
    id: 'demo-crash-2',
    platform: 'iOS',
    message: 'Unexpected empty robot response',
    stackTrace: 'DemoError.emptyResponse\n    at RobotClient.sendCommand (RobotClient.swift:36)',
    createdAt: '2026-10-29T01:40:00.000Z',
  },
];

export const commands = [
  { id: 'demo-command-1', name: 'Move to home', platform: 'Android', status: 'success' },
  { id: 'demo-command-2', name: 'Close gripper', platform: 'iOS', status: 'success' },
  { id: 'demo-command-3', name: 'Move joint 2', platform: 'Android', status: 'failure' },
];
