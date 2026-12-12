import { useEffect, useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import CircularProgress from '@mui/material/CircularProgress'
import Divider from '@mui/material/Divider'
import Paper from '@mui/material/Paper'
import Typography from '@mui/material/Typography'
import { getApiErrorMessage } from '../api/apiError'
import { getUserOrders } from '../api/orderApi'
import type { Order } from '../types/order'

/**
 * 2023-05-20T14:30:00 → 2023/05/20 14:30
 *
 * 格式照舊版 Orders.vue:74-84 的 toLocaleString('zh-TW', {...})：
 * 年月日補零、帶時分、不帶秒。
 *
 * 跟後台 OrderManagement 的 toLocaleString()（沒給參數，會帶秒和上午/下午）
 * 不一樣，兩邊本來就各自指定，不是寫錯。
 */
const formatDate = (value: string | null): string => {
  if (!value) return ''

  return new Date(value).toLocaleString('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/**
 * 我的訂單 —— 使用者看自己的訂單紀錄。
 *
 * 不收 onNotify：這一頁只有「抓資料」一件事，失敗就在畫面中間顯示 Alert，
 * 沒有任何「做完要跟你講一聲」的操作。跟 ProductList / About 同一類。
 *
 * 走 GET /api/orders/user/{userId}，不是後台那支 /api/admin/orders。
 */
function Orders() {
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)

  /*
    沒有任何使用者事件可以掛 —— 進到這一頁就要抓，所以用 useEffect。
    （對照 UserManagement 的 handleOpenHistory：那個是按鈕觸發，就寫在 handler 裡。）

    依賴陣列是空的：只在元件第一次出現時跑一次。
    裡面用到的 getUserOrders 是 import 進來的，不會每次重建，不用列進去。
  */
  useEffect(() => {
    const loadOrders = async () => {
      try {
        setLoading(true)
        setFetchError(null)

        /*
          登入時 Login.tsx:49 存的。舊版 Orders.vue:63-66 拿不到就直接 return，
          畫面會一直卡在初始狀態；這裡改成給一句話，不然使用者不知道發生什麼事。
        */
        const userId = localStorage.getItem('userId')
        if (!userId) {
          setFetchError('無法確認登入身分，請重新登入。')
          return
        }

        setOrders(await getUserOrders(Number(userId)))
      } catch (err) {
        setFetchError(getApiErrorMessage(err))
      } finally {
        setLoading(false)
      }
    }

    loadOrders()
  }, [])

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', my: 8 }}>
        <CircularProgress />
      </Box>
    )
  }

  return (
    <Box sx={{ maxWidth: 900, mx: 'auto', p: 2.5 }}>
      {/* 左邊那條粗線照舊版 .section-title 的 border-left */}
      <Typography
        variant="h5"
        sx={{ mb: 3, fontWeight: 700, borderLeft: 5, borderColor: 'text.primary', pl: 2 }}
      >
        我的訂單
      </Typography>

      {fetchError && <Alert severity="error">{fetchError}</Alert>}

      {/*
        三種情況：抓壞了（上面的 Alert）／沒訂單（空狀態）／有訂單（卡片列表）。
        沒訂單和抓壞了要分開，不然後端掛掉時會顯示「目前沒有訂單紀錄」，
        使用者會以為自己真的沒買過。
      */}
      {!fetchError && orders.length === 0 ? (
        <Paper
          variant="outlined"
          sx={{ textAlign: 'center', py: 7.5, px: 2.5, borderStyle: 'dashed' }}
        >
          <Typography sx={{ fontSize: '4rem', mb: 2, opacity: 0.5 }}>📦</Typography>
          <Typography color="text.secondary" sx={{ mb: 3 }}>
            目前沒有訂單紀錄
          </Typography>
          {/*
            外觀用 MUI 的 Button，行為用 react-router 的 Link ——
            component={RouterLink} 就是「畫成按鈕，但點下去走前端路由」。
            用 <a href="/"> 的話整頁會重新載入。
          */}
          <Button component={RouterLink} to="/" variant="contained">
            去逛逛
          </Button>
        </Paper>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          {orders.map((order) => (
            <Paper key={order.id} variant="outlined" sx={{ overflow: 'hidden' }}>
              {/* 卡片頂部：編號 + 日期 + 狀態。舊版是深色漸層底 */}
              <Box
                sx={{
                  px: 3,
                  py: 1.75,
                  bgcolor: 'grey.800',
                  color: 'common.white',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 2,
                }}
              >
                <Box>
                  <Typography sx={{ fontWeight: 600 }}>
                    <Box
                      component="span"
                      sx={{
                        fontSize: '0.75rem',
                        bgcolor: 'rgba(255,255,255,0.2)',
                        px: 1,
                        py: 0.25,
                        borderRadius: 1,
                        mr: 1,
                      }}
                    >
                      訂單編號
                    </Box>
                    {order.id}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'grey.400' }}>
                    {formatDate(order.orderDate)}
                  </Typography>
                </Box>

                {/*
                  舊版 Orders.vue:86-94 有一個 translateStatus 把 PENDING 翻成「處理中」。
                  這裡不需要了 —— 後端加了 model/OrderStatus.java 之後，
                  資料庫存的本來就是中文，再翻一次反而是第二份清單。

                  也沒做顏色對應，跟 UserManagement / OrderManagement 一致，
                  理由同樣是「狀態清單由後端決定，前端寫顏色表會變成第二份」。
                  舊版這裡是有四色 badge 的，要加回來的話跟我說。
                */}
                <Chip label={order.status} size="small" sx={{ bgcolor: 'common.white' }} />
              </Box>

              {/* 商品明細 */}
              {order.items.length === 0 ? (
                <Typography
                  variant="body2"
                  sx={{ px: 3, py: 2, color: 'text.disabled', fontStyle: 'italic' }}
                >
                  無商品明細顯示 (可能是舊訂單或資料異常)
                </Typography>
              ) : (
                <Box sx={{ px: 3, bgcolor: 'grey.50' }}>
                  {order.items.map((item, index) => (
                    <Box key={item.id}>
                      {index > 0 && <Divider />}
                      <Box
                        sx={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 2,
                          py: 1.5,
                        }}
                      >
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {item.productName}
                        </Typography>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2.5 }}>
                          <Chip label={`x${item.quantity}`} size="small" variant="outlined" />
                          {/* 下單當時的單價，不是商品現在的價格 */}
                          <Typography variant="body2" sx={{ fontWeight: 700, minWidth: 80, textAlign: 'right' }}>
                            NT$ {item.price.toLocaleString()}
                          </Typography>
                        </Box>
                      </Box>
                    </Box>
                  ))}
                </Box>
              )}

              {/* 卡片底部：總金額 */}
              <Box
                sx={{
                  px: 3,
                  py: 1.75,
                  borderTop: 1,
                  borderColor: 'divider',
                  display: 'flex',
                  justifyContent: 'flex-end',
                  alignItems: 'baseline',
                  gap: 2,
                }}
              >
                <Typography variant="body2" color="text.secondary">
                  訂單金額
                </Typography>
                <Typography variant="h6" sx={{ fontWeight: 800, color: 'error.main' }}>
                  NT$ {order.totalAmount.toLocaleString()}
                </Typography>
              </Box>
            </Paper>
          ))}
        </Box>
      )}
    </Box>
  )
}

export default Orders
