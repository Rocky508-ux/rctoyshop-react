/**
 * 對應後端 OrderItemResponse.java —— 訂單裡的一項商品。
 *
 * productName 和 price 是「下單當時」抄下來的，不是現在去商品表查的。
 * 所以商品之後改名或調價，都不會影響已經成立的訂單。
 */
export interface OrderItem {
  id: number

  productId: string
  productName: string

  quantity: number
  /** 下單當時的單價，不是商品現在的價格 */
  price: number
}

/**
 * 對應後端 OrderResponse.java —— 一張訂單。
 *
 * 後端的 OrderResponse 沒有 isNew（Spring Data JDBC 的內部旗標），
 * 所以這裡也沒有，欄位名稱和順序跟後端一對一。
 */
export interface Order {
  id: string
  userId: number

  totalAmount: number
  totalItems: number

  status: string
  /** 後端回的是 ISO 字串，例如 "2023-05-20T14:30:00" */
  orderDate: string

  shippingAddress: string

  /** 沒有明細時後端回空陣列不是 null，所以這裡不用寫 `?` */
  items: OrderItem[]
}
