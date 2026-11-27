import apiClient from './client'
import type { Product, ProductCreateRequest, ProductUpdateRequest } from '../types/product'

/**
 * 後台「商品管理」專用的 API。
 *
 * 跟 productApi.ts 分開是因為後端也是分開的：
 *   productApi      → /api/products        （ProductController，所有人都能看）
 *   adminProductApi → /api/admin/products  （AdminProductController，只有管理員能改）
 *
 * 列表用的 getProducts 不在這裡 —— 後台和前台看的是同一份清單，
 * 直接用 productApi 的那支就好，不用重複寫一次。
 */

/** POST /api/admin/products — 新增商品，回傳剛建好的那一筆（含後端生的 id） */
export const createProduct = async (data: ProductCreateRequest): Promise<Product> => {
  const res = await apiClient.post<Product>('/admin/products', data)
  return res.data
}

/** PUT /api/admin/products/{id} — 更新商品，回傳更新後的那一筆 */
export const updateProduct = async (
  id: string,
  data: ProductUpdateRequest,
): Promise<Product> => {
  const res = await apiClient.put<Product>(`/admin/products/${id}`, data)
  return res.data
}

/** DELETE /api/admin/products/{id} — 刪除商品。後端回 204 沒有 body，所以是 Promise<void> */
export const deleteProduct = async (id: string): Promise<void> => {
  await apiClient.delete(`/admin/products/${id}`)
}

/**
 * POST /api/admin/products/upload — 上傳一張圖片，回傳它的路徑（例如 "/image/abc.jpg"）。
 *
 * 這支跟其他 API 不一樣：送的不是 JSON，是 FormData。
 * 檔案沒辦法塞進 JSON，所以瀏覽器用 multipart/form-data 這種格式送二進位內容。
 *
 * 'file' 這個名字必須跟後端 @RequestParam("file") 一模一樣，對不上後端會收到空的。
 *
 * 不用自己設 Content-Type —— 交給 axios，它會自動補上 multipart/form-data
 * 以及一段瀏覽器產生的 boundary（分隔不同欄位用的隨機字串）。手動設反而會漏掉 boundary。
 */
export const uploadProductImage = async (file: File): Promise<string> => {
  const formData = new FormData()
  formData.append('file', file)

  const res = await apiClient.post<{ url: string }>('/admin/products/upload', formData)
  return res.data.url
}
