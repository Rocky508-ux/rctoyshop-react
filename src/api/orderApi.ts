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

/**
 * GET /api/orders/statuses — 所有合法的訂單狀態。
 *
 * 回的是中文字串陣列（處理中／已出貨／已送達／已完成／已取消），
 * 唯一來源是後端的 model/OrderStatus.java。
 *
 * 前端不自己寫死一份 —— 寫死就變成第二份清單，跟後端遲早會不一致。
 * 舊版 OrderManagement.vue:26-29 就是寫死的，而且少了「已完成」，
 * 結果後台改不到那一半已完成的訂單。
 *
 * 放在 /orders 不是 /admin/orders：它只是一份常數清單，
 * 之後使用者自己的訂單頁要拿它做篩選也用得到。
 */
export const getOrderStatuses = async (): Promise<string[]> => {
  const res = await apiClient.get<string[]>('/orders/statuses')
  return res.data
}

/**
 * PUT /api/admin/orders/{id} — 後台改訂單狀態。
 *
 * 後端收 OrderStatusUpdateRequest（只有一個 status 欄位），
 * 回整張更新後的 OrderResponse。
 *
 * 送不在清單裡的值會被 OrderService 擋下，回 400 +「必須是下列其中之一：…」。
 */
export const updateOrderStatus = async (id: string, status: string): Promise<Order> => {
  const res = await apiClient.put<Order>(`/admin/orders/${id}`, { status })
  return res.data
}
