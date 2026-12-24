import api from '../../../api/axiosClient';

export class AuthenticationError extends Error {
  constructor(message = 'Your session has expired. Please sign in again.') {
    super(message);
    this.name = 'AuthenticationError';
  }
}

export class RouteNotFoundError extends Error {
  constructor(message, cause) {
    super(message, cause ? { cause } : undefined);
    this.name = 'RouteNotFoundError';
  }
}

function asRecord(value) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('The server returned an invalid vendor response.');
  }
  return value;
}

function asString(value, field) {
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new Error(`The server response is missing ${field}.`);
  }
  return String(value);
}

function optionalString(value, field) {
  if (value == null || value === '') return undefined;
  return asString(value, field);
}

function apiErrorMessage(value) {
  if (typeof value !== 'object' || value === null) return undefined;
  const record = value;
  const error = typeof record.error === 'object' && record.error !== null ? record.error : undefined;
  const message =
    optionalString(error?.message, 'an error message') ??
    optionalString(record.message, 'an error message') ??
    optionalString(record.error, 'an error message');
  if (!message) return undefined;
  const rawDetails = error?.details ?? record.details ?? record.errors;
  const details = Array.isArray(rawDetails)
    ? rawDetails
        .map((item) => {
          if (typeof item === 'string') return item;
          if (typeof item === 'object' && item !== null) {
            return optionalString(item.message ?? item.msg ?? item.error, 'a validation error');
          }
          return undefined;
        })
        .filter((item) => Boolean(item))
    : [];
  return details.length ? `${message}: ${details.join('; ')}` : message;
}

function unwrapList(value) {
  if (Array.isArray(value)) {
    return { items: value, metadata: {} };
  }
  const response = asRecord(value);
  const data = response.data;
  if (Array.isArray(data)) {
    return { items: data, metadata: response };
  }
  const nested = typeof data === 'object' && data !== null && !Array.isArray(data) ? asRecord(data) : {};
  const items =
    nested.vendors ??
    nested.items ??
    nested.data ??
    response.vendors ??
    response.items;
  if (!Array.isArray(items)) {
    throw new Error('The server returned an invalid list response.');
  }
  return { items, metadata: { ...response, ...nested } };
}

function assignedProjects(value) {
  if (value == null) return [];
  if (!Array.isArray(value)) {
    throw new Error('The server returned an invalid project list for a vendor.');
  }
  return value.map((project) => {
    if (typeof project === 'string' || typeof project === 'number') {
      const name = String(project);
      return { id: name, name };
    }
    const record = asRecord(project);
    const id = asString(record.id ?? record._id ?? record.projectId ?? record.name ?? record.projectName, 'a project identifier');
    const name = asString(record.name ?? record.projectName ?? id, 'a project name');
    return { id, name };
  });
}

function activityHistory(value) {
  if (value == null) return undefined;
  if (!Array.isArray(value)) {
    throw new Error('The server returned an invalid vendor activity history.');
  }
  return value.map((item, index) => {
    const record = asRecord(item);
    return {
      id: optionalString(record.id ?? record._id, 'an activity identifier') ?? String(index),
      action: asString(record.action ?? record.event ?? record.type, 'an activity action'),
      createdAt: asString(record.createdAt ?? record.timestamp ?? record.date, 'an activity date'),
      ...(record.description != null ? { description: asString(record.description, 'an activity description') } : {}),
      ...(record.ipAddress != null || record.ip != null
        ? { ipAddress: asString(record.ipAddress ?? record.ip, 'an activity IP address') }
        : {}),
      ...(record.device != null ? { device: asString(record.device, 'an activity device') } : {}),
      ...(record.before !== undefined ? { before: record.before } : {}),
      ...(record.after !== undefined ? { after: record.after } : {}),
    };
  });
}

function mapVendor(value) {
  const record = asRecord(value);
  const lastLoginAt = optionalString(record.lastLoginAt, 'a last login date');
  const lastLoginIp = optionalString(record.lastLoginIp, 'a last login IP address');
  const lastLoginDevice = optionalString(record.lastLoginDevice, 'a last login device');
  const id = asString(record.id ?? record._id, 'a vendor identifier');
  const rawStatus = record.status ?? record.accountStatus;
  const statusValue =
    rawStatus === undefined && typeof record.isActive === 'boolean'
      ? record.isActive
        ? 'active'
        : 'inactive'
      : rawStatus;
  const statusLower = String(statusValue).toLowerCase();
  const status = statusLower === 'active' ? 'active' : 'inactive';
  const vendorStatus =
    statusLower === 'pending'
      ? 'Pending'
      : statusLower === 'active'
        ? 'Active'
        : 'Inactive';
  const phoneNumber = record.phoneNumber ?? record.phone ?? '';
  return {
    id,
    vendorId: optionalString(record.vendorId, 'a vendor code') ?? id,
    fullName: asString(record.fullName ?? record.name, 'a vendor name'),
    email: asString(record.email, 'a vendor email address'),
    phoneNumber: String(phoneNumber),
    state: optionalString(record.state, 'a state') ?? '',
    city: optionalString(record.city, 'a city') ?? '',
    pincode: optionalString(record.pincode, 'a pincode') ?? '',
    vendorStatus,
    verificationDate: optionalString(record.verificationDate, 'a verification date') ?? '',
    assignedProjects: assignedProjects(record.assignedProjects ?? record.projectIds ?? record.projects),
    status,
    createdAt: asString(record.createdAt ?? record.created_at, 'a creation date'),
    ...(record.createdBy && typeof record.createdBy === 'object'
      ? {
          createdBy: {
            id: asString(record.createdBy.id ?? record.createdBy._id, 'a creator identifier'),
            name: asString(record.createdBy.name ?? record.createdBy.fullName ?? record.createdBy.email ?? 'Admin', 'a creator name'),
          },
        }
      : {}),
    ...(record.updatedAt || record.updated_at
      ? { updatedAt: asString(record.updatedAt ?? record.updated_at, 'an update date') }
      : {}),
    ...(lastLoginAt ? { lastLoginAt } : {}),
    ...(lastLoginIp ? { lastLoginIp } : {}),
    ...(lastLoginDevice ? { lastLoginDevice } : {}),
    ...(record.activityHistory != null || record.auditLogs != null
      ? { activityHistory: activityHistory(record.activityHistory ?? record.auditLogs) }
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
    if (error.response?.status === 404 && error.response?.data?.error?.code === 'ROUTE_NOT_FOUND') {
      throw new RouteNotFoundError(message, error);
    }
    throw new Error(message);
  }
}

export async function listVendors(params, signal) {
  const query = new URLSearchParams({
    page: String(params.page),
    limit: String(params.pageSize),
  });
  if (params.search) query.set('search', params.search);
  if (params.projectId) query.set('projectId', params.projectId);
  if (params.status) query.set('isActive', String(params.status === 'active'));
  query.set('sortBy', 'createdAt');
  query.set('sortOrder', 'desc');

  const raw = await request(`/vendors?${query.toString()}`, { signal });
  const { items, metadata } = unwrapList(raw);
  const pagination =
    typeof metadata.pagination === 'object' && metadata.pagination !== null
      ? asRecord(metadata.pagination)
      : {};
  const totalValue =
    metadata.total ??
    metadata.totalCount ??
    pagination.total ??
    items.length;
  const pageValue = metadata.page ?? pagination.page ?? params.page;
  const pageSizeValue = metadata.limit ?? pagination.limit ?? params.pageSize;

  return {
    vendors: items.map(mapVendor),
    total: totalValue,
    page: pageValue,
    pageSize: pageSizeValue,
  };
}

export async function getVendor(id) {
  const raw = await request(`/vendors/${encodeURIComponent(id)}`);
  const record = asRecord(raw);
  const data = asRecord(record.data ?? record);
  const vendor = asRecord(data.vendor ?? record.vendor ?? data);
  return mapVendor({ ...record, ...data, ...vendor });
}

export async function getVendorAudit(id, page = 1, limit = 25) {
  const query = new URLSearchParams({ page: String(page), limit: String(limit) });
  const raw = await request(`/vendors/${encodeURIComponent(id)}/audit?${query.toString()}`);
  const response = asRecord(raw);
  const data = response.data;
  const nested = typeof data === 'object' && data !== null ? asRecord(data) : {};
  const items = nested.logs ?? nested.activities ?? response.logs ?? [];
  return activityHistory(items) ?? [];
}

export async function createVendor(input) {
  const raw = await request('/vendors', {
    method: 'POST',
    body: JSON.stringify({
      name: input.fullName,
      email: input.email,
      ...(input.phoneNumber ? { phoneNumber: input.phoneNumber } : {}),
      password: input.password,
      state: input.state,
      ...(input.city ? { city: input.city } : {}),
      ...(input.pincode ? { pincode: input.pincode } : {}),
      ...(input.verificationDate ? { verificationDate: input.verificationDate } : {}),
      projectIds: input.assignedProjects,
      isActive: true,
    }),
  });
  const record = asRecord(raw);
  return mapVendor(record.data ?? record.vendor ?? record);
}

export async function updateVendor(id, input) {
  const raw = await request(`/vendors/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify({
      name: input.fullName,
      email: input.email,
      ...(input.phoneNumber !== undefined ? { phoneNumber: input.phoneNumber } : {}),
      ...(input.state !== undefined ? { state: input.state } : {}),
      ...(input.city !== undefined ? { city: input.city } : {}),
      ...(input.pincode !== undefined ? { pincode: input.pincode } : {}),
      ...(input.verificationDate !== undefined ? { verificationDate: input.verificationDate } : {}),
      projectIds: input.assignedProjects,
    }),
  });
  const record = asRecord(raw);
  return mapVendor(record.data ?? record.vendor ?? record);
}

export async function updateVendorStatus(id, status) {
  const raw = await request(`/vendors/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ isActive: status === 'active' }),
  });
  const record = asRecord(raw);
  return mapVendor(record.data ?? record.vendor ?? record);
}

export async function updateVendorsStatus(vendorIds, isActive) {
  if (vendorIds.length === 0 || vendorIds.some((id) => !id.trim())) {
    throw new Error('Select at least one valid vendor.');
  }
  const status = isActive ? 'active' : 'inactive';
  const results = await Promise.allSettled(vendorIds.map((id) => updateVendorStatus(id, status)));
  const authenticationFailure = results.find(
    (result) => result.status === 'rejected' && result.reason instanceof AuthenticationError
  );
  if (authenticationFailure?.status === 'rejected') throw authenticationFailure.reason;
  return {
    usedIndividualFallback: true,
    updatedVendors: results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : [])),
    failures: results.flatMap((result, index) =>
      result.status === 'rejected' ? [{ vendorId: vendorIds[index], error: result.reason }] : []
    ),
  };
}

export async function resetVendorPassword(id, password) {
  await request(`/vendors/${encodeURIComponent(id)}/reset-password`, {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export async function deleteVendor(id) {
  await request(`/vendors/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
