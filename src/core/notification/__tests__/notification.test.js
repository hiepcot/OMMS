jest.mock('../../../config/database', () => jest.fn());

const {
  NOTIFICATION_TEMPLATES,
  buildEolEmailHtml,
  createDeliveryLog,
  getEolRecipients,
  renderTemplate,
} = require('../index');

describe('core/notification', () => {
  test('builds EOL email html with asset details', () => {
    const html = buildEolEmailHtml({
      threshold: 30,
      generatedAt: '2026-05-13T00:00:00.000Z',
      assets: [{
        asset_tag: 'LT-001',
        name: 'Laptop',
        category: 'IT Equipment',
        department: 'IT',
        days_until_eol: 10,
        eol_date: '2026-06-01',
      }],
    });

    expect(html).toContain('The Kinetic Vault');
    expect(html).toContain('LT-001');
    expect(html).toContain('Laptop');
  });

  test('loads active EOL recipients', async () => {
    const rows = [{ email: 'it@example.com', name: 'IT' }];
    const select = jest.fn().mockReturnThis();
    const where = jest.fn().mockResolvedValue(rows);
    const conn = jest.fn(() => ({ select, where }));

    await expect(getEolRecipients(conn)).resolves.toEqual(rows);
    expect(conn).toHaveBeenCalledWith('email_recipients');
    expect(select).toHaveBeenCalledWith('email', 'name');
    expect(where).toHaveBeenCalledWith({ is_active: true, notify_eol: true });
  });

  test('creates notification delivery log rows', async () => {
    const row = { id: 'log-1', status: 'pending' };
    const returning = jest.fn().mockResolvedValue([row]);
    const insert = jest.fn(() => ({ returning }));
    const conn = jest.fn(() => ({ insert }));

    await expect(createDeliveryLog(conn, {
      templateKey: 'test_email',
      recipient: 'it@example.com',
      subject: 'Subject',
      payload: { to: 'it@example.com' },
      factoryId: 'factory-1',
      createdBy: 'user-1',
    })).resolves.toEqual(row);

    expect(conn).toHaveBeenCalledWith('notification_delivery_log');
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({
      channel: 'email',
      template_key: 'test_email',
      recipient: 'it@example.com',
      subject: 'Subject',
      status: 'pending',
      attempts: 0,
      factory_id: 'factory-1',
      created_by: 'user-1',
    }));
  });

  test('defines required Phase 1 notification templates', () => {
    [
      'request_submitted',
      'request_approved',
      'request_rejected',
      'onboarding_completed',
      'offboarding_completed',
      'maintenance_due',
      'low_stock',
      'license_expiry',
    ].forEach((key) => {
      expect(NOTIFICATION_TEMPLATES[key]).toBeTruthy();
      expect(renderTemplate(key, { title: 'Test' }).subject).toBeTruthy();
    });
  });
});
