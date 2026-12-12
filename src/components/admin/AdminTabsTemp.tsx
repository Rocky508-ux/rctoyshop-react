import { useState } from 'react'
import Box from '@mui/material/Box'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import OrderManagement from './OrderManagement'
import ProductManagement from './ProductManagement'
import UserManagement from './UserManagement'

interface AdminTabsTempProps {
  onNotify: (message: string) => void
}

/**
 * ⚠️ 暫時的後台外殼，看完 Admin.tsx 轉完就整個刪掉。
 *
 * 存在的理由：Admin.vue（側邊選單 + 四個分頁）還沒轉，
 * 但用戶管理和商品管理都已經做好了，沒有這層就只能用手打網址才看得到。
 *
 * 真正的 Admin.tsx 會是側邊選單 + 四個分頁（用戶／商品／訂單／統計），
 * 到時候這個檔案、App.tsx 的 import 和 <Route path="/admin"> 都要改掉。
 *
 * value / onChange 是 Tabs 的標準用法，跟 Dialog 的 open 同一套：
 * Tabs 自己不記得你點了哪個，是我們用 state 記著、再告訴它要顯示哪一個。
 */
function AdminTabsTemp({ onNotify }: AdminTabsTempProps) {
  const [tab, setTab] = useState(0)

  return (
    <Box>
      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
        <Tabs value={tab} onChange={(_event, newValue: number) => setTab(newValue)}>
          <Tab label="用戶管理" />
          <Tab label="商品管理" />
          <Tab label="訂單管理" />
        </Tabs>
      </Box>

      {/*
        被蓋住的那一頁直接不畫（而不是用 CSS 藏起來），
        切回來時會重新掛載、重新抓一次資料，資料才不會是舊的。

        從三元運算子改成三行 `&&`，因為多了第三個分頁 ——
        `A ? X : B ? Y : Z` 這種疊起來的三元很難讀。

        `條件 && <元件 />` 的意思是「條件成立才畫這個」：
        JS 的 && 在左邊是 false 時直接回 false 不看右邊，
        而 React 遇到 false 就什麼都不畫。
      */}
      {tab === 0 && <UserManagement onNotify={onNotify} />}
      {tab === 1 && <ProductManagement onNotify={onNotify} />}
      {tab === 2 && <OrderManagement onNotify={onNotify} />}
    </Box>
  )
}

export default AdminTabsTemp
