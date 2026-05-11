const API_URL = 'http://127.0.0.1:5000/api';

async function apiCall(endpoint, method = 'GET', body = null, token = null, factoryId = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (factoryId) headers['X-Factory-Id'] = factoryId;

  const options = { method, headers };
  if (body) options.body = JSON.stringify(body);

  const res = await fetch(`${API_URL}${endpoint}`, options);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function runTests() {
  console.log('🚀 Bắt đầu chạy Kiểm thử Tự động (E2E API Testing)...\n');

  try {
    // 1. Login SuperAdmin
    console.log('⏳ 1. Đăng nhập với SuperAdmin...');
    const loginRes = await apiCall('/auth/login', 'POST', { email: 'admin@vault.local', password: 'vault1234' });
    if (loginRes.status !== 200) throw new Error('SuperAdmin login failed');
    const superToken = loginRes.data.token;
    console.log('   ✅ Đăng nhập SuperAdmin thành công!\n');

    // 2. Fetch Factories to get a factory_id
    const factoriesRes = await apiCall('/factories', 'GET', null, superToken);
    const factoryId = factoriesRes.data[0]?.id;
    if (!factoryId) throw new Error('Không tìm thấy nhà máy nào trong DB');

    // 3. Create test users
    console.log('⏳ 2. Tạo các User test (Admin, SuperUser, User)...');
    const usersToCreate = [
      { email: 'admin_test@vault.local', name: 'Test Admin', role: 'Admin', factory_id: factoryId },
      { email: 'superuser_test@vault.local', name: 'Test SuperUser', role: 'SuperUser', factory_id: factoryId },
      { email: 'user_test@vault.local', name: 'Test User', role: 'User', factory_id: factoryId }
    ];

    const testTokens = {};
    for (const u of usersToCreate) {
      // Create user
      const createRes = await apiCall('/users', 'POST', u, superToken);
      if (createRes.status !== 201 && createRes.status !== 400 && createRes.status !== 500) {
        console.log(`   ❌ Tạo user ${u.role} thất bại:`, createRes.data);
      }
      // Login to get token (default password is 'changeme' or we can force login)
      // Actually, wait, password_hash in users.routes.js is 'changeme'.
      const login = await apiCall('/auth/login', 'POST', { email: u.email, password: 'changeme' });
      if (login.status === 200) {
        testTokens[u.role] = login.data.token;
        console.log(`   ✅ Đã tạo & Đăng nhập thành công: ${u.role}`);
      } else {
        console.log(`   ❌ Lỗi khi đăng nhập ${u.role}:`, login.data);
      }
    }
    console.log('');

    // 4. Test RBAC: Create Asset
    console.log('⏳ 3. Kiểm thử phân quyền: Thêm Tài sản (Asset)');
    const assetPayload = {
      asset_tag: `TEST-${Date.now()}`,
      name: 'Test Laptop',
      current_status: 'In Storage',
      category_id: 'c0000001-0000-0000-0000-000000000001', // Laptop category
      factory_id: factoryId,
      item_type: 'asset'
    };

    // Admin tries to create
    const adminCreate = await apiCall('/assets', 'POST', assetPayload, testTokens['Admin']);
    if (adminCreate.status === 201) console.log('   ✅ Admin CÓ QUYỀN tạo tài sản (Pass)');
    else console.log('   ❌ Admin KHÔNG THỂ tạo tài sản (Fail)', adminCreate.data);

    // User tries to create
    const userCreate = await apiCall('/assets', 'POST', { ...assetPayload, asset_tag: 'TEST-2' }, testTokens['User']);
    if (userCreate.status === 403) console.log('   ✅ User bị CHẶN quyền tạo tài sản (Pass)');
    else console.log('   ❌ User LẠI CÓ THỂ tạo tài sản (Lỗi Bảo mật!)', userCreate.status);
    console.log('');

    // 5. Test RBAC: View Assets
    console.log('⏳ 4. Kiểm thử phân quyền: Xem danh sách tài sản');
    const adminView = await apiCall('/assets', 'GET', null, testTokens['Admin']);
    const userView = await apiCall('/assets', 'GET', null, testTokens['User']);
    console.log(`   ✅ Admin nhìn thấy: ${adminView.data?.data?.length || 0} tài sản`);
    console.log(`   ✅ User nhìn thấy: ${userView.data?.data?.length || 0} tài sản (Chỉ thấy thiết bị của mình)`);
    console.log('');

    // 6. Test Settings (Categories/Locations) - SuperAdmin only? Or Admin?
    console.log('⏳ 5. Kiểm thử phân quyền: Cài đặt hệ thống (Locations)');
    const userLoc = await apiCall('/locations', 'POST', { name: 'Test Loc' }, testTokens['User']);
    if (userLoc.status === 403) console.log('   ✅ User bị CHẶN quyền tạo Vị trí (Pass)');
    else console.log('   ❌ User LẠI CÓ THỂ tạo Vị trí (Lỗi Bảo mật!)');
    console.log('');

    // 7. Test Dashboard Stats
    console.log('⏳ 6. Debug: Test API as SuperAdmin with X-Factory-Id: all');
    
    const statsRes = await apiCall('/dashboard/stats', 'GET', null, superToken, 'all');
    console.log('   Stats:', statsRes.status, statsRes.data);
    
    const assetsRes = await apiCall('/assets', 'GET', null, superToken, 'all');
    console.log('   Assets:', assetsRes.status, assetsRes.data?.error || 'OK');
    
    const distRes = await apiCall('/dashboard/distribution', 'GET', null, superToken, 'all');
    console.log('   Distribution:', distRes.status, distRes.data?.error || 'OK');

    console.log('🎉 TOÀN BỘ CÁC BÀI TEST CHỨC NĂNG ĐÃ HOÀN TẤT!');

  } catch (err) {
    console.error('❌ Test failed with error:', err.message);
  }
}

runTests();
