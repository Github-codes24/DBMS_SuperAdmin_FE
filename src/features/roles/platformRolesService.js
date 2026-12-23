import api from '../../api/axiosClient';

export async function fetchPlatformModules(signal) {
  const res = await api.get('/platform-roles/modules', { signal });
  return res.data?.data ?? { modules: [], actions: [] };
}

export async function listPlatformRoles(params = {}, signal) {
  const res = await api.get('/platform-roles', {
    params,
    signal,
  });
  return res.data?.data ?? { roles: [], pagination: { total: 0, page: 1, limit: 10, totalPages: 1 } };
}

export async function listActivePlatformRoles(signal) {
  const data = await listPlatformRoles({ activeOnly: true, page: 1, limit: 200 }, signal);
  return data.roles || [];
}

export async function getPlatformRoleById(roleId, signal) {
  const res = await api.get(`/platform-roles/${encodeURIComponent(roleId)}`, { signal });
  return res.data?.data;
}

export async function createPlatformRole(payload) {
  const res = await api.post('/platform-roles', payload);
  return res.data?.data;
}

export async function updatePlatformRole(roleId, payload) {
  const res = await api.patch(`/platform-roles/${encodeURIComponent(roleId)}`, payload);
  return res.data?.data;
}

export async function togglePlatformRoleStatus(roleId, isActive) {
  const res = await api.patch(`/platform-roles/${encodeURIComponent(roleId)}/status`, { isActive });
  return res.data?.data;
}

export async function deletePlatformRole(roleId) {
  const res = await api.delete(`/platform-roles/${encodeURIComponent(roleId)}`);
  return res.data?.data;
}
