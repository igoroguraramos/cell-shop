import axios, { AxiosError } from 'axios';
import type { ApiError } from '@/types';

export const api = axios.create({
  baseURL: `${import.meta.env.VITE_API_URL ?? 'http://localhost:3001'}/api`,
  timeout: 30_000,
  headers: { 'Content-Type': 'application/json' },
});

export function extractApiError(error: unknown): ApiError {
  if (error instanceof AxiosError && error.response?.data) {
    return error.response.data as ApiError;
  }
  return {
    error: 'NETWORK_ERROR',
    message: 'Erro de conexão. Verifique sua internet e tente novamente.',
    statusCode: 0,
  };
}
