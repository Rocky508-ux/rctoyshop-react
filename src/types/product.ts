/** 對應後端 ProductImage.java */
export interface ProductImage {
  id: number
  imagePath: string
  isMain: boolean
}

/** 對應後端 Product.java */
export interface Product {
  id: string
  name: string
  description: string
  price: number
  stock: number
  status: string

  studio: string
  estimatedArrival: string

  scale: string
  dimensions: string
  material: string

  categoryId: string
  tag: string
  type: string

  createdAt: string
  updatedAt: string

  images: ProductImage[]
}

/**
 * 對應後端 ProductImageRequest.java —— 送出去的一張圖片。
 *
 * 沒有 id（Product 的 ProductImage 有）—— 圖片是跟著商品整包存的，
 * 後端會把舊的全刪掉再整批寫入，所以前端不用也不該指定 id。
 */
export interface ProductImageRequest {
  imagePath: string
  isMain: boolean
}

/**
 * 對應後端 ProductCreateRequest.java —— 新增商品時送出的資料。
 *
 * name / price / stock 沒有 `?`，因為後端標了 @NotBlank / @NotNull，一定要帶。
 * 其餘都是選填，跟 UserCreateRequest 的規則一樣。
 *
 * 沒有 id / createdAt / updatedAt —— 後端自己決定（id 是 UUID、時間是 now()）。
 */
export interface ProductCreateRequest {
  name: string
  price: number
  stock: number

  description?: string
  status?: string

  studio?: string
  estimatedArrival?: string

  scale?: string
  dimensions?: string
  material?: string

  categoryId?: string
  tag?: string
  type?: string

  images?: ProductImageRequest[]
}

/**
 * 對應後端 ProductUpdateRequest.java —— 更新商品時送出的資料。
 *
 * 每個欄位都是選填（`?`），後端是「null 代表這次不改這一項」，
 * 所以只改庫存的話送 { stock: 5 } 就夠了，其他欄位不會被洗掉。
 * 跟 UserUpdateRequest 同一套規則。
 */
export interface ProductUpdateRequest {
  name?: string
  price?: number
  stock?: number

  description?: string
  status?: string

  studio?: string
  estimatedArrival?: string

  scale?: string
  dimensions?: string
  material?: string

  categoryId?: string
  tag?: string
  type?: string

  images?: ProductImageRequest[]
}
