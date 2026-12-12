import apiClient from './client'
import type { Order } from '../types/order'

/**
 * GET /api/orders/user/{userId} — 查某個使用者的所有訂單。
 *
 * 沒有訂單時回的是 200 + 空陣列，不是 404 ——
 * 舊版後端在這種情況回 204 No Content，前端拿到空字串，接著 .map() 就炸，
 * 後端 DTO 重構第③批的①已經改掉了。
 * 所以這裡不用像舊版 Vue 那樣特地去 catch 404 再塞一個空陣列。
 */
export const getUserOrders = async (userId: number): Promise<Order[]> => {
  const res = await apiClient.get<Order[]>(`/orders/user/${userId}`)
  return res.data
}

/**
 * GET /api/admin/orders — 後台取得所有訂單。
 *
 * 跟上面那支走不同的 Controller（AdminOrderController），
 * 分法跟 userApi / adminUserApi 一樣：/api/orders 是使用者看自己的，
 * /api/admin/orders 是管理員看全部的。
 */
export const getAllOrders = async (): Promise<Order[]> => {
  const res = await apiClient.get<Order[]>('/admin/orders')
  return res.data
}
