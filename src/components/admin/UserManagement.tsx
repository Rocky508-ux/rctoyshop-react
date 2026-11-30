import { useCallback, useEffect, useState, type MouseEvent } from 'react'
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
import Paper from '@mui/material/Paper'
import Stack from '@mui/material/Stack'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { createUser, deleteUser, getAllUsers, updateUser } from '../../api/adminUserApi'
import { getApiErrorMessage } from '../../api/apiError'
import { getUserOrders } from '../../api/orderApi'
import type { Order } from '../../types/order'
import type { AdminUserUpdateRequest, User, UserCreateRequest } from '../../types/user'

interface UserManagementProps {
  /** 呼叫它會讓右上角跳一則通知。實作在 App.tsx */
  onNotify: (message: string) => void
}

/** 2026-01-23T10:00:00 → 2026/1/23。沒有值就顯示 N/A */
const formatDate = (value: string | null): string =>
  value ? new Date(value).toLocaleDateString() : 'N/A'

/**
 * 後台 → 用戶管理。
 *
 * 它不是一個「頁面」—— 最後會變成 Admin 的其中一個分頁，
 * 所以放在 components/admin/ 而不是 views/。
 * 目前先在 App.tsx 掛一條暫時的 /admin/users 路由，才看得到畫面。
 */
function UserManagement({ onNotify }: UserManagementProps) {
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)

  /*
    按下「停用」要先跳確認視窗，而且視窗裡要講出是哪一位使用者，
    所以這裡存的不是 true / false，而是「哪一筆」——

      null    = 視窗關著
      某個 user = 視窗開著，而且正在問這一筆

    一個 state 同時回答了「開不開」和「是誰」。
  */
  const [statusTarget, setStatusTarget] = useState<User | null>(null)
  /** 刪除的確認視窗，跟 statusTarget 同一套做法：null = 關著，某個 user = 正在問這一筆 */
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null)

  /*
    「新增用戶」的視窗。

    這個跟上面兩個不一樣 —— 新增不需要知道「是哪一筆」，所以存 true / false 就夠了。
    上面兩個存的是 User 物件，是因為視窗裡要寫出使用者的名字。
  */
  const [addOpen, setAddOpen] = useState(false)

  /*
    表單的五個欄位，一個欄位一個 useState，跟 Register / Contact 一樣。
    欄位名稱對齊後端的 UserCreateRequest：email、password、name、phone、birthday。
  */
  const [addEmail, setAddEmail] = useState('')
  const [addPassword, setAddPassword] = useState('')
  const [addName, setAddName] = useState('')
  const [addPhone, setAddPhone] = useState('')
  const [addBirthday, setAddBirthday] = useState('')

  /*
    「編輯用戶」的視窗。

    這個跟新增不一樣，回到 statusTarget / deleteTarget 那一套存「哪一筆」——
    因為編輯一定是針對某個人，送 API 時需要他的 id。

      null    = 視窗關著
      某個 user = 視窗開著，而且正在編輯這一筆

    四個欄位的暫存 state 跟 MemberCenter 的 edit* 同一個做法：
    使用者在視窗裡打的字先存在這裡，按「取消」就整包丟掉，
    editTarget 裡那一筆原始資料從頭到尾不會被動到。
  */
  const [editTarget, setEditTarget] = useState<User | null>(null)
  const [editName, setEditName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editPhone, setEditPhone] = useState('')
  const [editBirthday, setEditBirthday] = useState('')

  /*
    「購買紀錄」的視窗。第四個 *Target，跟上面三個完全同一套：

      null    = 視窗關著
      某個 user = 視窗開著，而且正在看這一筆的紀錄

    存 User 物件而不是 true / false 的理由跟 statusTarget 一樣 ——
    標題要寫出名字，而且待會要拿他的 id 去打 API。
  */
  const [historyTarget, setHistoryTarget] = useState<User | null>(null)

  /*
    這一筆使用者的訂單，還有抓訂單時自己的 loading / error。

    ⚠️ 為什麼不共用最上面那組 loading / fetchError？
    因為那兩個是「整頁」的 —— 看 :323 和 :331，loading 為 true 時整個元件
    直接 return 一個轉圈圈，表格連畫都不會畫。視窗是長在表格裡面的，
    整頁被換掉的話視窗也跟著消失了。所以視窗要有自己的一組。
  */
  const [orders, setOrders] = useState<Order[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)

  /**
   * 確認鈕按下去之後、API 還沒回來的那段時間，用來把兩顆按鈕變灰。
   * 所有視窗共用一個就夠了 —— 同時只會有一個視窗開著。
   */
  const [submitting, setSubmitting] = useState(false)

  /*
    抓列表單獨拉出來，因為停用成功之後還要再抓一次。

    它被寫進下面 useEffect 的依賴陣列，所以要用 useCallback 包起來 ——
    不包的話每次重新渲染都是一個新的函式，useEffect 會以為依賴變了而重跑，
    變成無限迴圈。這就是當初講 useCallback 時說的「函式被放進別人的依賴陣列」。
  */
  const loadUsers = useCallback(async () => {
    try {
      setLoading(true)
      setFetchError(null)
      const data = await getAllUsers()
      setUsers(data)
    } catch (err) {
      setFetchError(getApiErrorMessage(err))
      onNotify('無法獲取用戶列表，請稍後再試')
    } finally {
      setLoading(false)
    }
  }, [onNotify])

  useEffect(() => {
    loadUsers()
  }, [loadUsers])

  /**
   * 確認視窗按下「確定」才會跑到這裡。
   * ACTIVE 就改成 DISABLED，反過來也一樣 —— 同一個函式處理停用和啟用兩種情況。
   */
  const handleConfirmToggleStatus = async () => {
    // statusTarget 的型別是 User | null，不先擋掉 null 下面不能寫 statusTarget.id
    if (!statusTarget) return

    const newStatus = statusTarget.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE'

    try {
      setSubmitting(true)
      // 只送 status 一個欄位，沒帶的欄位後端收到 null 就不會動到
      await updateUser(statusTarget.id, { status: newStatus })
      onNotify(`用戶「${statusTarget.name}」已${newStatus === 'ACTIVE' ? '啟用' : '停用'}`)
      setStatusTarget(null)
      // 重抓一次，讓表格上的狀態標籤跟著變
      await loadUsers()
    } catch (err) {
      onNotify(getApiErrorMessage(err))
    } finally {
      // 放 finally，失敗時按鈕才不會永遠卡在灰色
      setSubmitting(false)
    }
  }

  /**
   * 刪除的確認視窗按下「確定」才會跑到這裡。
   *
   * 跟 handleConfirmToggleStatus 幾乎一樣，差別只有中間那一行：
   * 這裡呼叫的是 deleteUser，而且它回 Promise<void>，沒有東西可以接。
   */
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return

    try {
      setSubmitting(true)
      await deleteUser(deleteTarget.id)
      onNotify(`用戶「${deleteTarget.name}」已刪除`)
      setDeleteTarget(null)
      // 重抓一次，刪掉的那一列才會從表格消失
      await loadUsers()
    } catch (err) {
      onNotify(getApiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  /**
   * 打開新增視窗前先把五個欄位清空。
   *
   * 要清空是因為這些 state 不會自己歸零 —— 上次打字留下的東西會一直在，
   * 不清的話第二次打開會看到上次輸入到一半的內容。
   */
  const handleOpenAdd = () => {
    setAddEmail('')
    setAddPassword('')
    setAddName('')
    setAddPhone('')
    setAddBirthday('')
    setAddOpen(true)
  }

  /**
   * 新增視窗按下「儲存」才會跑到這裡。
   */
  const handleSaveAdd = async () => {
    /*
      送出前先自己擋一次必填。

      TextField 上的 required 只是畫面上那顆星號，它要配 <form> 的送出才會真的擋，
      這裡沒有用 <form>，所以必須自己檢查。

      而且後端 @Valid 失敗目前會變成 500，前端拿不到「哪個欄位錯了」，
      所以必填這種低級錯誤在前端先擋掉比較好。
    */
    if (!addName.trim() || !addEmail.trim() || !addPassword) {
      onNotify('名稱、Email、密碼為必填')
      return
    }

    /*
      空字串不能送出去 ——

      phone 後端是 @Pattern，null 它當成沒填、放行，但 "" 會被拿去比對格式然後失敗。
      birthday 後端是 LocalDate，收到 "" 連轉型都過不了。

      `addPhone.trim() || undefined` 的意思是：有值就用值，是空字串就改成 undefined。
      而 undefined 的欄位 axios 轉 JSON 時會整個拿掉，後端就收到 null。
    */
    const payload: UserCreateRequest = {
      name: addName.trim(),
      email: addEmail.trim(),
      password: addPassword,
      phone: addPhone.trim() || undefined,
      birthday: addBirthday || undefined,
    }

    try {
      setSubmitting(true)
      const created = await createUser(payload)
      onNotify(`用戶「${created.name}」已新增`)
      setAddOpen(false)
      // 重抓一次，新的那一列才會出現在表格裡
      await loadUsers()
    } catch (err) {
      onNotify(getApiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  /**
   * 打開編輯視窗前，先把那一筆的現有資料填進四個欄位。
   *
   * 跟 handleOpenAdd 剛好相反 —— 新增是把欄位清空，編輯是把現有的值填進去，
   * 使用者才看得到「原本是什麼」，改哪一格就動哪一格。
   *
   * phone 和 birthday 後面補 `|| ''` 是因為資料庫裡它們可能是 null，
   * 而 TextField 的 value 收到 null 會從「受控」變成「不受控」，React 會在 Console 警告。
   * 空字串才是「這個輸入框是空的」的正確寫法。
   */
  const handleOpenEdit = (user: User) => {
    setEditName(user.name)
    setEditEmail(user.email)
    setEditPhone(user.phone || '')
    setEditBirthday(user.birthday || '')
    setEditTarget(user)
  }

  /**
   * 編輯視窗按下「儲存」才會跑到這裡。
   */
  const handleSaveEdit = async () => {
    // editTarget 的型別是 User | null，不先擋掉 null 下面不能寫 editTarget.id
    if (!editTarget) return

    // 必填的只有名稱和 Email，跟新增一致（編輯不需要密碼）
    if (!editName.trim() || !editEmail.trim()) {
      onNotify('名稱、Email 為必填')
      return
    }

    /*
      跟新增一樣，空字串要轉成 undefined 再送出去。

      ⚠️ 這也代表「把原本有的手機清空」做不到 ——
      清空後送出去是 undefined，後端當成「這次不改」。
      要能清空的話得後端改設計（例如空字串代表清除），先照舊版不處理。
    */
    const payload: AdminUserUpdateRequest = {
      name: editName.trim(),
      email: editEmail.trim(),
      phone: editPhone.trim() || undefined,
      birthday: editBirthday || undefined,
    }

    try {
      setSubmitting(true)
      const updated = await updateUser(editTarget.id, payload)
      onNotify(`用戶「${updated.name}」已更新`)
      setEditTarget(null)
      // 重抓一次，表格上那一列才會換成新的資料
      await loadUsers()
    } catch (err) {
      onNotify(getApiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  /**
   * 按下「紀錄」才會跑到這裡。
   *
   * 這裡沒有用 useEffect —— 因為有「按鈕被按」這個事件可以掛。
   * 最上面那個 useEffect（:135）是另一回事：元件一出現就要抓用戶列表，
   * 沒有任何事件可以掛，只能靠 effect。
   *
   * 三個動作的順序是有意義的：
   *   1. setHistoryTarget 先開視窗，不然要等 API 回來畫面才有反應，像當掉
   *   2. setOrders([]) 清掉上一位的訂單，不清的話新視窗會先閃一下別人的資料
   *   3. 才去打 API
   */
  const handleOpenHistory = async (user: User) => {
    setHistoryTarget(user)
    setOrders([])
    setHistoryError(null)

    try {
      setHistoryLoading(true)
      // 後端查無資料回的是 200 + []，不是 404，所以不用像舊版那樣特地 catch 404
      const data = await getUserOrders(user.id)
      setOrders(data)
    } catch (err) {
      setHistoryError(getApiErrorMessage(err))
    } finally {
      setHistoryLoading(false)
    }
  }

  /*
    不顯示自己 —— 管理員不應該在這裡停用或刪掉自己的帳號。

    舊版多存了一個 filteredUsers 的 ref，每次抓完資料要記得同步更新兩個地方。
    這裡直接從 users 算出來就好：它是「從別的 state 算得出來的值」，不用 useState。

    localStorage 沒有 userId 時 Number(null) 會是 0，不會等於任何人的 id，
    所以那種情況就是全部都顯示，不用另外判斷。
  */
  const currentUserId = Number(localStorage.getItem('userId'))
  const visibleUsers = users.filter((user) => user.id !== currentUserId)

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
      {/*
        標題和「新增用戶」按鈕排成一列：
        justifyContent="space-between" 把兩邊推到最左和最右，
        alignItems="center" 讓按鈕跟標題的中線對齊。
      */}
      <Stack
        direction="row"
        sx={{ mb: 3, justifyContent: 'space-between', alignItems: 'center' }}
      >
        <Typography variant="h5" sx={{ fontWeight: 700 }}>
          用戶管理
        </Typography>
        <Button variant="contained" onClick={handleOpenAdd}>
          新增用戶
        </Button>
      </Stack>

      <TableContainer component={Paper} variant="outlined">
        <Table>
          <TableHead>
            <TableRow sx={{ bgcolor: 'grey.100' }}>
              <TableCell>ID</TableCell>
              <TableCell>名稱</TableCell>
              <TableCell>Email</TableCell>
              <TableCell>註冊日期</TableCell>
              <TableCell>狀態</TableCell>
              <TableCell align="right">操作</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {visibleUsers.length === 0 ? (
              <TableRow>
                {/* colSpan 讓這一格橫跨六個欄位，文字才能置中在整個表格 */}
                <TableCell colSpan={6} align="center" sx={{ py: 5 }}>
                  <Typography color="text.secondary">目前沒有用戶</Typography>
                </TableCell>
              </TableRow>
            ) : (
              visibleUsers.map((user) => (
                <TableRow key={user.id} hover>
                  <TableCell>{user.id}</TableCell>
                  <TableCell>{user.name}</TableCell>
                  <TableCell>{user.email}</TableCell>
                  <TableCell>{formatDate(user.createdAt)}</TableCell>
                  <TableCell>
                    {/* Chip = 小圓角標籤，對照舊版自己刻的 .status-badge */}
                    <Chip
                      size="small"
                      label={user.status === 'ACTIVE' ? '啟用中' : '已停用'}
                      color={user.status === 'ACTIVE' ? 'success' : 'default'}
                    />
                  </TableCell>
                  <TableCell align="right">
                    {/*
                      Stack direction="row" 讓兩顆按鈕橫向排、中間空 1 單位。
                      靠右對齊要寫在 sx 裡 —— justifyContent 不是 Stack 的 prop。
                    */}
                    <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                      {/*
                        這裡寫 onClick={() => handleOpenEdit(user)}，
                        不能寫成 onClick={handleOpenEdit(user)} ——
                        後者是「現在就呼叫它」，畫面一畫出來就會跑，而且八筆會跑八次。
                        包一層箭頭函式才是「被按的時候才拿這一筆去跑」。
                      */}
                      <Button
                        size="small"
                        variant="outlined"
                        color="info"
                        onClick={() => handleOpenHistory(user)}
                      >
                        紀錄
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => handleOpenEdit(user)}
                      >
                        編輯
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        color={user.status === 'ACTIVE' ? 'warning' : 'success'}
                        // 不是「現在就設定」，是「被按的時候才把這一筆存進 statusTarget」
                        onClick={() => setStatusTarget(user)}
                      >
                        {user.status === 'ACTIVE' ? '停用' : '啟用'}
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        color="error"
                        onClick={() => setDeleteTarget(user)}
                      >
                        刪除
                      </Button>
                    </Stack>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/*
        確認視窗。它從頭到尾都寫在這裡、一直存在，
        open 是 true 才顯示出來 —— 不是按下按鈕的時候才「叫出」一個視窗。

        open={statusTarget !== null}：有存到某一筆就顯示，是 null 就不顯示。
        onClose 是「使用者想關了」（按 ESC 或點旁邊灰色區域），
        真正關掉它的是我們自己把 statusTarget 設回 null。
      */}
      <Dialog open={statusTarget !== null} onClose={() => setStatusTarget(null)}>
        <DialogTitle>確認變更狀態</DialogTitle>
        <DialogContent>
          <DialogContentText>
            確定要將用戶「{statusTarget?.name}」
            {statusTarget?.status === 'ACTIVE' ? '停用' : '啟用'}嗎？
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setStatusTarget(null)} disabled={submitting}>
            取消
          </Button>
          <Button onClick={handleConfirmToggleStatus} variant="contained" disabled={submitting}>
            {submitting ? '處理中…' : '確定'}
          </Button>
        </DialogActions>
      </Dialog>

      {/*
        刪除的確認視窗。跟上面那個是兩個獨立的 Dialog，
        各自看各自的 state，所以不會互相干擾。

        刪除是救不回來的，所以確定鈕用 color="error" 染紅，
        文案也寫明「無法復原」。
      */}
      <Dialog open={deleteTarget !== null} onClose={() => setDeleteTarget(null)}>
        <DialogTitle>確認刪除</DialogTitle>
        <DialogContent>
          <DialogContentText>
            確定要刪除用戶「{deleteTarget?.name}」嗎？此操作無法復原。
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)} disabled={submitting}>
            取消
          </Button>
          <Button
            onClick={handleConfirmDelete}
            variant="contained"
            color="error"
            disabled={submitting}
          >
            {submitting ? '刪除中…' : '確定刪除'}
          </Button>
        </DialogActions>
      </Dialog>

      {/*
        新增用戶的視窗。

        open 這次直接看 addOpen 這個 true / false，不用再寫 !== null。

        fullWidth + maxWidth="sm" 讓視窗撐到固定寬度，
        不然裡面只有幾個輸入框時，視窗會縮得很窄很醜。
      */}
      <Dialog open={addOpen} onClose={() => setAddOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>新增用戶</DialogTitle>
        <DialogContent>
          {/*
            Stack 預設就是直向排列，spacing={2} 是每個輸入框之間的間距。
            最上面補 mt:1 是因為 TextField 的 label 浮在框線上方，
            不留空間的話會被 DialogTitle 切到。

            每個 TextField 都是同一組寫法：
              value    = 現在的值（從 state 來）
              onChange = 使用者打字時，把新的值寫回 state
            這就是 Vue 的 v-model 拆成兩半，跟 Register 完全一樣。
          */}
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              label="名稱"
              value={addName}
              onChange={(e) => setAddName(e.target.value)}
              required
              fullWidth
            />
            <TextField
              label="Email"
              type="email"
              value={addEmail}
              onChange={(e) => setAddEmail(e.target.value)}
              required
              fullWidth
            />
            {/* type="password" 讓打進去的字變成圓點 */}
            <TextField
              label="密碼"
              type="password"
              value={addPassword}
              onChange={(e) => setAddPassword(e.target.value)}
              required
              fullWidth
            />
            <TextField
              label="手機"
              value={addPhone}
              onChange={(e) => setAddPhone(e.target.value)}
              placeholder="0912345678"
              fullWidth
            />
            {/*
              type="date" 會跳出瀏覽器內建的日曆選擇器。

              slotProps 是「把設定轉交給 TextField 裡面的小零件」：
                inputLabel → 上方那個 label，shrink 讓它固定縮在框線上，
                             不然會跟預設顯示的 "年/月/日" 疊在一起
                htmlInput  → 真正的 <input> 本身

              預設只有按右邊那個小日曆圖示才會跳日曆。
              showPicker() 是瀏覽器給 input 的方法，意思就是「現在把選擇器打開」，
              掛在 onClick 上，點輸入框的任何地方都會跳出來。

              onClick 要寫在 htmlInput 裡面，不能直接寫在 TextField 上 ——
              TextField 最外層是一個 div，寫在外面的話 e.currentTarget 會是那個 div，
              div 沒有 showPicker() 這個方法。
            */}
            <TextField
              label="生日"
              type="date"
              value={addBirthday}
              onChange={(e) => setAddBirthday(e.target.value)}
              slotProps={{
                inputLabel: { shrink: true },
                htmlInput: {
                  onClick: (e: MouseEvent<HTMLInputElement>) => e.currentTarget.showPicker(),
                },
              }}
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddOpen(false)} disabled={submitting}>
            取消
          </Button>
          <Button onClick={handleSaveAdd} variant="contained" disabled={submitting}>
            {submitting ? '儲存中…' : '儲存'}
          </Button>
        </DialogActions>
      </Dialog>

      {/*
        編輯用戶的視窗。

        跟上面新增那個是兩個完全獨立的 Dialog，各看各的 state，不會互相干擾：
          新增看 addOpen（true / false）
          編輯看 editTarget（null / 某一筆）

        少了密碼欄 —— 新增是從無到有、密碼一定要給；
        編輯是「沒帶的欄位後端就不改」，不想改密碼就不要送。

        標題帶上名字，使用者才知道自己正在改誰。
        editTarget?.name 的 `?.` 是因為視窗關著時 editTarget 是 null，
        關閉的動畫還在跑的那零點幾秒仍然會渲染一次，沒有 `?.` 會炸。
      */}
      <Dialog
        open={editTarget !== null}
        onClose={() => setEditTarget(null)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>編輯用戶「{editTarget?.name}」</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              label="名稱"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              required
              fullWidth
            />
            <TextField
              label="Email"
              type="email"
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
              required
              fullWidth
            />
            <TextField
              label="手機"
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
              placeholder="0912345678"
              fullWidth
            />
            {/* slotProps 的兩個設定跟新增那邊一樣，理由見上面那段註解 */}
            <TextField
              label="生日"
              type="date"
              value={editBirthday}
              onChange={(e) => setEditBirthday(e.target.value)}
              slotProps={{
                inputLabel: { shrink: true },
                htmlInput: {
                  onClick: (e: MouseEvent<HTMLInputElement>) => e.currentTarget.showPicker(),
                },
              }}
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditTarget(null)} disabled={submitting}>
            取消
          </Button>
          <Button onClick={handleSaveEdit} variant="contained" disabled={submitting}>
            {submitting ? '儲存中…' : '儲存'}
          </Button>
        </DialogActions>
      </Dialog>

      {/*
        購買紀錄的視窗。四欄照舊版 UserManagement.vue:72-76：訂單ID / 日期 / 總金額 / 狀態。

        maxWidth="md" + fullWidth：訂單表格比上面那幾個視窗寬，
        預設的 sm 會太擠。
      */}
      <Dialog
        open={historyTarget !== null}
        onClose={() => setHistoryTarget(null)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>{historyTarget?.name} 的購買紀錄</DialogTitle>
        <DialogContent>
          {/*
            三種狀態依序擋掉，跟整頁的 loading / fetchError / 表格同一個順序：
            還在抓 → 轉圈圈；抓壞了 → 紅字；都沒有才輪到資料。

            舊版 Vue 只有「有沒有訂單」兩種，抓壞了會默默顯示「沒有購買紀錄」，
            分不出是真的沒買過還是後端掛了。
          */}
          {historyLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', my: 4 }}>
              <CircularProgress />
            </Box>
          ) : historyError ? (
            <Alert severity="error">{historyError}</Alert>
          ) : orders.length === 0 ? (
            <DialogContentText>該用戶沒有購買紀錄。</DialogContentText>
          ) : (
            <TableContainer component={Paper} variant="outlined">
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ bgcolor: 'grey.100' }}>
                    <TableCell>訂單ID</TableCell>
                    <TableCell>日期</TableCell>
                    <TableCell align="right">總金額</TableCell>
                    <TableCell>狀態</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {orders.map((order) => (
                    <TableRow key={order.id}>
                      <TableCell>{order.id}</TableCell>
                      <TableCell>{formatDate(order.orderDate)}</TableCell>
                      {/*
                        toLocaleString() 讓 12800 顯示成 12,800，跟舊版一致。
                      */}
                      <TableCell align="right">
                        NT$ {order.totalAmount.toLocaleString()}
                      </TableCell>
                      {/*
                        狀態沒有做顏色對應 —— 種子資料是中文（已完成／已出貨／處理中／已取消），
                        新下的單是 PENDING，兩套混在一起。等 OrderManagement 決定怎麼統一再說。
                      */}
                      <TableCell>
                        <Chip label={order.status} size="small" />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHistoryTarget(null)}>關閉</Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

export default UserManagement
