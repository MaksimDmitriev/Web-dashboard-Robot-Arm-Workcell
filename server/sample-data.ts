// These examples are fictional. Nothing is connected to the robot yet.
// Times are UTC: in Singapore (UTC+8) they read 14:31–15:04 on 12 Nov 2026, as in the Figma mockups.
export const crashes = [
  {
    id: 'demo-crash-1',
    platform: 'Android',
    message: 'Robot connection timed out',
    stackTrace: 'SocketTimeoutException: Read timed out\n    at RobotClient.sendCommand(RobotClient.kt:42)',
    createdAt: '2026-11-12T07:03:52.000Z',
  },
  {
    id: 'demo-crash-2',
    platform: 'Android',
    message: 'Command readback failed',
    stackTrace: 'IllegalStateException: Readback did not match the command\n    at RobotClient.verifyReadback(RobotClient.kt:88)',
    createdAt: '2026-11-12T06:56:27.000Z',
  },
  {
    id: 'demo-crash-3',
    platform: 'iOS',
    message: 'Robot connection interrupted',
    stackTrace: 'DemoError.connectionInterrupted\n    at RobotClient.receive (RobotClient.swift:52)',
    createdAt: '2026-11-12T06:42:09.000Z',
  },
  {
    id: 'demo-crash-4',
    platform: 'Android',
    message: 'Invalid robot response',
    stackTrace: 'JsonDataException: Expected an array of joint angles\n    at RobotResponseParser.parse(RobotResponseParser.kt:27)',
    createdAt: '2026-11-12T06:31:46.000Z',
  },
];

export const commands = [
  { id: 'demo-command-1', name: 'Set joint angles', platform: 'Android', status: 'success', createdAt: '2026-11-12T07:04:18.000Z' },
  { id: 'demo-command-2', name: 'Move to position', platform: 'Android', status: 'failure', createdAt: '2026-11-12T07:03:52.000Z' },
  { id: 'demo-command-3', name: 'Step J6 +', platform: 'Android', status: 'success', createdAt: '2026-11-12T07:02:10.000Z' },
  { id: 'demo-command-4', name: 'Set joint angles', platform: 'Android', status: 'success', createdAt: '2026-11-12T06:59:44.000Z' },
  { id: 'demo-command-5', name: 'Move to position', platform: 'iOS', status: 'success', createdAt: '2026-11-12T06:58:03.000Z' },
  { id: 'demo-command-6', name: 'Step J4 −', platform: 'Android', status: 'failure', createdAt: '2026-11-12T06:56:27.000Z' },
];
