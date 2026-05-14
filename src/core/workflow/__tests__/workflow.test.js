jest.mock('../../../config/database', () => jest.fn());

const {
  REQUEST_STAGES,
  getForwardStage,
  getStageLabel,
  recordWorkflow,
} = require('../index');

describe('core/workflow', () => {
  test('maps known forwarding teams to request stages', () => {
    expect(getForwardStage('IT')).toBe(REQUEST_STAGES.FORWARDED_IT);
    expect(getForwardStage('Maintenance')).toBe(REQUEST_STAGES.FORWARDED_MAINTENANCE);
    expect(getForwardStage('Security')).toBe('forwarded_security');
  });

  test('returns a label for known stages', () => {
    expect(getStageLabel(REQUEST_STAGES.RESOLVED)).toBeTruthy();
    expect(getStageLabel('custom_stage')).toBe('custom_stage');
  });

  test('records workflow rows with actor metadata', async () => {
    const insert = jest.fn().mockResolvedValue();
    const conn = jest.fn(() => ({ insert }));

    await recordWorkflow('request-1', 'approved', { id: 'user-1', name: 'User', role: 'Admin' }, {
      fromStage: 'pending_approval',
      toStage: 'approved',
      note: 'ok',
      conn,
    });

    expect(conn).toHaveBeenCalledWith('request_workflow');
    expect(insert).toHaveBeenCalledWith({
      request_id: 'request-1',
      action: 'approved',
      actor_id: 'user-1',
      actor_name: 'User',
      actor_role: 'Admin',
      from_stage: 'pending_approval',
      to_stage: 'approved',
      forwarded_to: null,
      note: 'ok',
    });
  });
});
