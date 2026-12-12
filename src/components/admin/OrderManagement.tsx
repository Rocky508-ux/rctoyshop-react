import { useCallback, useEffect, useState } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import CircularProgress from '@mui/material/CircularProgress'
import Paper from '@mui/material/Paper'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { getAllUsers } from '../../api/adminUserApi'
import { getApiErrorMessage } from '../../api/apiError'
import { getAllOrders } from '../../api/orderApi'
import type { Order } from '../../types/order'
import type { User } from '../../types/user'

interface OrderManagementProps {
  /** 呼叫它會讓右上角跳一則通知。實作在 App.tsx */
  onNotify: (message: string) => void
}

/**
 * 2023-05-20T14:30:00 → 2023/5/20 下午2:30:00
 *
 * 用 toLocaleString() 不是 toLocaleDateString()，所以會帶時間 ——
 * 這是照舊版 OrderManagement.vue:22。
 * 用戶管理那邊的「註冊日期」只到日，兩邊格式本來就不同，不是寫錯。
 */
const formatDateTime = (value: string | null): string =>
  value ? new Date(value).toLocaleString() : 'N/A'

/**
 * 後台 → 訂單管理。
 *
 * 跟 UserManagement 一樣放在 components/admin/ 而不是 views/ ——
 * 它沒有自己的路由，是 AdminTabsTemp 的第三個分頁。
 *
 * ⚠️ 目前是第①塊（唯讀的列表）。
 * 狀態欄還不能改、也還沒有「查看詳情」，那是第②③塊。
 */
function OrderManagement({ onNotify }: OrderManagementProps) {
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)

  /*
    訂單身上只有 userId（數字），畫面上要顯示的是顧客名字，
    所以要另外把使用者抓回來做對照。舊版也是這樣做的（usersMap）。

    存成 Map 而不是陣列，是因為每畫一列都要查一次 ——
    用 users.find(u => u.id === order.userId) 的話，20 筆訂單 × 8 個使用者
    = 每次重新渲染都要比對 160 次。Map.get() 直接拿，不用找。
  */
  const [userNames, setUserNames] = useState<Map<number, string>>(new Map())

  /*
    這裡用 useEffect 是對的 —— 沒有任何「使用者按了什麼」的事件，
    是「這個分頁被打開」就要抓資料。
    （對照 UserManagement 的 handleOpenHistory：那個有按鈕可以掛，就不用 effect。）
  */
  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      setFetchError(null)

      /*
        Promise.all：兩支 API 同時發出去，等兩邊都回來。

        寫成上下兩行 await 也會動，但那是「等第一支回來，才發第二支」，
        要等的時間變成兩支相加。這兩支互相不需要對方的結果，可以一起等。

        中括號是在拆回傳值：Promise.all 回的是一個照順序排的陣列，
        第一格是 getAllOrders 的結果，第二格是 getAllUsers 的。
      */
      const [orderList, userList] = await Promise.all([getAllOrders(), getAllUsers()])

      setOrders(orderList)
      setUserNames(new Map(userList.map((user: User) => [user.id, user.name])))
    } catch (err) {
      setFetchError(getApiErrorMessage(err))
      onNotify('無法獲取訂單列表，請稍後再試')
    } finally {
      setLoading(false)
    }
  }, [onNotify])

  useEffect(() => {
    loadData()
  }, [loadData])

  /**
   * userId → 顧客名字。查不到就顯示 ID，照舊版 OrderManagement.vue:122。
   *
   * 查不到是會發生的 —— 使用者被刪掉了，但他的訂單還在
   * （schema.sql 的外鍵沒有 ON DELETE CASCADE，訂單是歷史憑證不該跟著消失）。
   */
  const getUserName = (userId: number): string =>
    userNames.get(userId) ?? `User ID: ${userId}`

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', my: 8 }}>
        <CircularProgress />
      </Box>
    )
  }

  if (fetchError) {
    return <Alert severity="error">{fetchError}</Alert>
  }

  return (
    <Box>
      <Typography variant="h5" sx={{ mb: 3, fontWeight: 700 }}>
        訂單管理
      </Typography>

      <TableContainer component={Paper} variant="outlined">
        <Table>
          <TableHead>
            <TableRow sx={{ bgcolor: 'grey.100' }}>
              <TableCell>訂單編號</TableCell>
              <TableCell>顧客</TableCell>
              <TableCell>日期</TableCell>
              <TableCell align="right">總金額</TableCell>
              <TableCell>狀態</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {orders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} align="center" sx={{ py: 5 }}>
                  <Typography color="text.secondary">目前沒有訂單</Typography>
                </TableCell>
              </TableRow>
            ) : (
              orders.map((order) => (
                <TableRow key={order.id} hover>
                  <TableCell>{order.id}</TableCell>
                  <TableCell>{getUserName(order.userId)}</TableCell>
                  <TableCell>{formatDateTime(order.orderDate)}</TableCell>
                  <TableCell align="right">
                    NT$ {order.totalAmount.toLocaleString()}
                  </TableCell>
                  <TableCell>
                    {/*
                      ⚠️ 第①塊先用唯讀的 Chip。
                      第③塊才換成下拉選單，選項去 GET /api/orders/statuses 抓。

                      沒有做顏色對應是刻意的 —— 狀態清單現在由後端的 OrderStatus
                      決定，寫一份「哪個狀態配哪個顏色」在前端又會變成第二份清單。
                    */}
                    <Chip label={order.status} size="small" />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  )
}

export default OrderManagement
