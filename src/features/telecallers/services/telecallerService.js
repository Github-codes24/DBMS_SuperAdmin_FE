import api from '../../../api/axiosClient';

export class AuthenticationError extends Error {
  constructor(message = 'Your session has expired. Please sign in again.') {
    super(message);
    this.name = 'AuthenticationError';
  }
}

function asRecord(value) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('The server returned an invalid telecaller response.');
  }
  return value;
}

function asString(value, field) {
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new Error(`The server response is missing ${field}.`);
  }
  return String(value);
}

function optionalString(value) {
  if (value == null || value === '') return undefined;
  return String(value);
}

function apiErrorMessage(value) {
  if (typeof value !== 'object' || value === null) return undefined;
  const record = value;
  const error = typeof record.error === 'object' && record.error !== null ? record.error : undefined;
  const message =
    optionalString(error?.message) ??
    optionalString(record.message) ??
    optionalString(record.error);
  if (!message) return undefined;
  const rawDetails = error?.details ?? record.details ?? record.errors;
  const details = Array.isArray(rawDetails)
    ? rawDetails
        .map((item) => {
          if (typeof item === 'string') return item;
          if (typeof item === 'object' && item !== null) {
            return optionalString(item.message ?? item.msg ?? item.error);
          }
          return undefined;
        })
        .filter(Boolean)
    : [];
  return details.length ? `${message}: ${details.join('; ')}` : message;
}

function mapTelecaller(value) {
  const record = asRecord(value);
  const id = asString(record.id ?? record._id, 'a telecaller identifier');
  const status = optionalString(record.status) || (record.isActive ? 'Active' : 'Pending');
  return {
    id,
    telecallerId: optionalString(record.telecallerId) ?? id,
    fullName: asString(record.fullName ?? record.name, 'a telecaller name'),
    mobileNumber: optionalString(record.mobileNumber ?? record.phoneNumber) ?? '',
    email: asString(record.email, 'a telecaller email'),
    vendorId: optionalString(record.vendorId ?? record.vendor?.id ?? record.vendor?._id) ?? '',
    vendor:
      record.vendor && typeof record.vendor === 'object'
        ? {
            id: asString(record.vendor.id ?? record.vendor._id, 'a vendor identifier'),
            vendorId: optionalString(record.vendor.vendorId) ?? '',
            name: optionalString(record.vendor.name ?? record.vendor.fullName ?? record.vendor.email) ?? 'Vendor',
          }
        : null,
    region: optionalString(record.region) ?? '',
    status,
    isActive: status === 'Active',
    createdAt: asString(record.createdAt ?? record.created_at, 'a creation date'),
    ...(record.lastLoginAt ? { lastLoginAt: String(record.lastLoginAt) } : {}),
    ...(record.lastLoginIp ? { lastLoginIp: String(record.lastLoginIp) } : {}),
    ...(record.lastLoginDevice ? { lastLoginDevice: String(record.lastLoginDevice) } : {}),
    ...(record.createdBy && typeof record.createdBy === 'object'
      ? {
          createdBy: {
            id: asString(record.createdBy.id ?? record.createdBy._id, 'a creator identifier'),
            name: optionalString(record.createdBy.name ?? record.createdBy.email) ?? 'Admin',
          },
        }
      : {}),
  };
}

async function request(path, init) {
  const method = (init?.method ?? 'GET').toUpperCase();
  let data;
  if (init?.body) {
    try {
      data = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
    } catch {
      data = init.body;
    }
  }
  try {
    const response = await api({
      url: path,
      method,
      data,
      signal: init?.signal ?? undefined,
    });
    return response.data;
  } catch (error) {
    if (error.response?.status === 401) {
      throw new AuthenticationError();
    }
    const bodyMessage = apiErrorMessage(error.response?.data);
    const message =
      bodyMessage ||
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      'Request failed.';
    throw new Error(message);
  }
}

export async function listTelecallers(params, signal) {
  const query = new URLSearchParams({
    page: String(params.page || 1),
    limit: String(params.pageSize || 10),
  });
  if (params.search) query.set('search', params.search);
  if (params.status) query.set('status', params.status);
  if (params.vendorId) query.set('vendorId', params.vendorId);
  query.set('sortBy', 'createdAt');
  query.set('sortOrder', 'desc');

  const raw = await request(`/telecallers?${query.toString()}`, { signal });
  const response = asRecord(raw);
  const data = asRecord(response.data ?? response);
  const items = Array.isArray(data.telecallers) ? data.telecallers : [];
  const pagination = typeof data.pagination === 'object' && data.pagination !== null ? data.pagination : {};

  return {
    telecallers: items.map(mapTelecaller),
    activeCount: Number(data.activeCount ?? 0),
    total: Number(pagination.total ?? items.length),
    page: Number(pagination.page ?? params.page ?? 1),
    pageSize: Number(pagination.limit ?? params.pageSize ?? 10),
  };
}

export async function getTelecaller(id) {
  const raw = await request(`/telecallers/${encodeURIComponent(id)}`);
  const record = asRecord(raw);
  const data = asRecord(record.data ?? record);
  return mapTelecaller(data.telecaller ?? data);
}

export async function getTelecallerAudit(id, page = 1, limit = 25) {
  const query = new URLSearchParams({ page: String(page), limit: String(limit) });
  const raw = await request(`/telecallers/${encodeURIComponent(id)}/audit?${query.toString()}`);
  const response = asRecord(raw);
  const data = asRecord(response.data ?? response);
  return Array.isArray(data.logs) ? data.logs : [];
}

export async function createTelecaller(input) {
  const raw = await request('/telecallers', {
    method: 'POST',
    body: JSON.stringify({
      name: input.fullName,
      mobileNumber: input.mobileNumber,
      email: input.email,
      vendorId: input.vendorId,
      region: input.region || '',
      status: input.status || 'Pending',
      ...(input.password ? { password: input.password } : {}),
    }),
  });
  const record = asRecord(raw);
  return mapTelecaller(record.data ?? record);
}

export async function updateTelecaller(id, input) {
  const raw = await request(`/telecallers/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify({
      name: input.fullName,
      mobileNumber: input.mobileNumber,
      email: input.email,
      vendorId: input.vendorId,
      region: input.region ?? '',
      status: input.status,
    }),
  });
  const record = asRecord(raw);
  return mapTelecaller(record.data ?? record);
}

export async function updateTelecallerStatus(id, status) {
  const raw = await request(`/telecallers/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  const record = asRecord(raw);
  return mapTelecaller(record.data ?? record);
}

export async function resetTelecallerPassword(id, password) {
  await request(`/telecallers/${encodeURIComponent(id)}/reset-password`, {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export async function deleteTelecaller(id) {
  await request(`/telecallers/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
