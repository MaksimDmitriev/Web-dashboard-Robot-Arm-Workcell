// Runs before each test file: adds DOM matchers such as toBeInTheDocument
// and removes rendered components after every test.
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(cleanup);
