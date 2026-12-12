import { useCallback, useEffect, useState } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogContentText from '@mui/material/DialogContentText'
import DialogTitle from '@mui/material/DialogTitle'
import MenuItem from '@mui/material/MenuItem'
import Paper from '@mui/material/Paper'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { getAllUsers } from '../../api/adminUserApi'
import { getApiErrorMessage } from '../../api/apiError'
import { getAllOrders, getOrderStatuses, updateOrderStatus } from '../../api/orderApi'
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
 * 三塊都做完了：①列表 ②查看詳情 ③狀態下拉。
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
    正在看詳情的那張訂單。null = 視窗關著。

    跟 UserManagement 的 statusTarget / deleteTarget / historyTarget 同一套寫法 ——
    不另外開一個 showDialog 的布林值，因為那會變成兩個 state 要同步
    （開著但沒有訂單、關了但訂單還留著，都是不該存在的狀態）。
    舊版 Vue 就是兩個：showDetailModal + selectedOrder。

    ⚠️ 這裡存的是「那一刻的那張訂單」，不是 id。所以 loadData 重抓之後，
    開著的視窗裡還是舊資料。目前沒差（詳情是唯讀的），第③塊改狀態時要留意。
  */
  const [detailTarget, setDetailTarget] = useState<Order | null>(null)

  /*
    下拉選單的選項，去 GET /api/orders/statuses 抓。

    不寫死在前端是刻意的 —— 舊版 OrderManagement.vue:26-29 把四個中文寫死，
    漏了「已完成」，結果後台永遠改不成那個狀態，但一半的訂單是那個值。
    清單只能有一份，那一份在後端的 OrderStatus。
  */
  const [statuses, setStatuses] = useState<string[]>([])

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

        ③ 之後變成三支一起抓，狀態清單也是一樣的道理（它誰都不依賴）。
        改成三支要記得左邊也補第三格，位置對位置。
      */
      const [orderList, userList, statusList] = await Promise.all([
        getAllOrders(),
        getAllUsers(),
        getOrderStatuses(),
      ])

      setOrders(orderList)
      setUserNames(new Map(userList.map((user: User) => [user.id, user.name])))
      setStatuses(statusList)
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

  /**
   * 改訂單狀態。照舊版 OrderManagement.vue:130-140 的「樂觀更新」：
   * 畫面先改好，再去打 API，失敗才還原。
   *
   * 不是「等 API 回來才改畫面」—— 那樣按下去會卡一下才動，感覺很鈍。
   */
  const handleStatusChange = async (order: Order, newStatus: string) => {
    // 失敗時要還原回去，所以先把舊的值記下來
    const previousStatus = order.status

    /*
      setOrders 這裡傳的是一個「函式」不是新陣列。

      prev 是 React 給你的「目前最新的 orders」。
      直接寫 setOrders(orders.map(...)) 也多半會動，但 orders 是這次渲染當下
      抓到的那一份，萬一同時有別的更新進來就會蓋掉對方。傳函式才保證拿到最新的。

      map 回的是一張新陣列、裡面那一筆也是用 { ...o, status } 複製出來的新物件 ——
      React 靠「是不是同一個物件」判斷要不要重畫，直接改 o.status 它看不出來。
      （舊版 Vue 可以直接改，那是 Vue 的機制不一樣，不是誰比較好。）
    */
    setOrders((prev) =>
      prev.map((o) => (o.id === order.id ? { ...o, status: newStatus } : o)),
    )

    try {
      await updateOrderStatus(order.id, newStatus)
      onNotify(`訂單 #${order.id} 狀態更新成功！`)
    } catch (err) {
      // 還原那一列。舊版是整個 fetchOrders() 重抓，這裡只還原改壞的那筆，
      // 結果一樣但不用再打一次 API，畫面也不會整個閃一下。
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, status: previousStatus } : o)),
      )
      onNotify(getApiErrorMessage(err))
    }
  }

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
              <TableCell align="center">操作</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {orders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ py: 5 }}>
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
                      選項來自後端，沒有寫死。

                      沒有做顏色對應是刻意的 —— 狀態清單由後端的 OrderStatus 決定，
                      寫一份「哪個狀態配哪個顏色」在前端又會變成第二份清單。

                      TextField select + MenuItem 是這個專案既有的下拉寫法
                      （ProductManagement 的商品類型／標籤也是這組）。

                      ⚠️ 萬一某筆訂單的 status 不在清單裡（例如資料庫被手動改過），
                      MUI 會顯示空白。目前不會發生：五個狀態涵蓋全部種子資料，
                      新訂單也是從 OrderStatus.PROCESSING 開始。
                    */}
                    <TextField
                      select
                      size="small"
                      value={order.status}
                      onChange={(event) => handleStatusChange(order, event.target.value)}
                      sx={{ minWidth: 120 }}
                    >
                      {statuses.map((status) => (
                        <MenuItem key={status} value={status}>
                          {status}
                        </MenuItem>
                      ))}
                    </TextField>
                  </TableCell>
                  <TableCell align="center">
                    {/*
                      onClick 直接把這一列的 order 塞進 detailTarget，視窗就開了。

                      不用打 API —— GET /api/admin/orders 回的 OrderResponse
                      本來就帶著 items，詳情要的四項資訊加明細全都在這張訂單裡。
                      （對照 UserManagement 的購買紀錄：那個的訂單不在使用者身上，
                      所以非打 API 不可。）
                    */}
                    <Button size="small" onClick={() => setDetailTarget(order)}>
                      查看詳情
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/*
        訂單詳情，唯讀。照舊版 OrderManagement.vue:43-62。

        open 不存布林值，直接問 detailTarget 是不是 null —— 兩者永遠一致。

        底下全部用 detailTarget?.xxx（問號）：視窗關掉的瞬間 detailTarget 變 null，
        但 MUI 的收合動畫還在跑，這段 JSX 會再被畫一次。
        沒有問號的話那一刻會讀 null 的屬性直接壞掉。
      */}
      <Dialog
        open={detailTarget !== null}
        onClose={() => setDetailTarget(null)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>訂單詳情 #{detailTarget?.id}</DialogTitle>
        <DialogContent>
          {/*
            四項基本資訊。舊版是 <p><strong>標籤:</strong> 值</p>，
            這裡用兩欄的 grid 讓標籤和值對齊（標籤寬度固定 80px）。
          */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: '80px 1fr',
              rowGap: 1.5,
              alignItems: 'center',
              mb: 3,
            }}
          >
            <Typography color="text.secondary">顧客</Typography>
            <Typography>{detailTarget ? getUserName(detailTarget.userId) : ''}</Typography>

            <Typography color="text.secondary">日期</Typography>
            <Typography>{formatDateTime(detailTarget?.orderDate ?? null)}</Typography>

            <Typography color="text.secondary">總金額</Typography>
            <Typography>NT$ {detailTarget?.totalAmount.toLocaleString()}</Typography>

            <Typography color="text.secondary">狀態</Typography>
            <Box>
              <Chip label={detailTarget?.status} size="small" />
            </Box>
          </Box>

          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
            訂購商品
          </Typography>

          {/*
            明細格式照舊版 :54 —— 商品名 (x數量) - NT$ 單價。
            price 是下單當時抄下來的單價，不是商品現在的價格（見 types/order.ts）。

            key 用 item.id 不用 productId —— 同一張訂單理論上不會有兩筆同商品，
            但 id 是主鍵，保證唯一。舊版用的是 productId。
          */}
          {detailTarget && detailTarget.items.length === 0 ? (
            <DialogContentText>這張訂單沒有商品明細。</DialogContentText>
          ) : (
            detailTarget?.items.map((item) => (
              <Paper
                key={item.id}
                variant="outlined"
                sx={{ px: 2, py: 1.25, mb: 1, bgcolor: 'grey.50' }}
              >
                <Typography variant="body2">
                  {item.productName} (x{item.quantity}) - NT$ {item.price.toLocaleString()}
                </Typography>
              </Paper>
            ))
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetailTarget(null)}>關閉</Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

export default OrderManagement
