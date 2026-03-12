import { describe, it, expect, vi } from 'vitest'

const mockSend = vi.fn().mockResolvedValue({})

vi.mock('@aws-sdk/client-dynamodb', () => ({
  DynamoDBClient: class MockDynamoDBClient {},
}))
vi.mock('@aws-sdk/lib-dynamodb', () => ({
  DynamoDBDocumentClient: { from: vi.fn(() => ({ send: mockSend })) },
  PutCommand: vi.fn(),
  GetCommand: vi.fn(),
  QueryCommand: vi.fn(),
  UpdateCommand: vi.fn(),
  ScanCommand: vi.fn(),
}))

const { createOrg, regenerateJoinCode } = await import('./orgs.mjs')

describe('orgs lib', () => {
  it('createOrg generates a 32-character uppercase hex join code', async () => {
    const result = await createOrg({ name: 'Test', ownerId: 'user_1' })

    expect(result.joinCode).toMatch(/^[0-9A-F]{32}$/)
    expect(result.orgId).toMatch(/^org_[0-9a-f]{16}$/)
  })

  it('regenerateJoinCode generates a 32-character uppercase hex code', async () => {
    mockSend.mockResolvedValueOnce({})
    const newCode = await regenerateJoinCode('org_123')

    expect(newCode).toMatch(/^[0-9A-F]{32}$/)
  })

  it('generates unique codes', async () => {
    const codes = new Set()
    for (let i = 0; i < 100; i++) {
      const result = await createOrg({ name: 'Test', ownerId: 'user_1' })
      codes.add(result.joinCode)
    }
    expect(codes.size).toBe(100)
  })
})
