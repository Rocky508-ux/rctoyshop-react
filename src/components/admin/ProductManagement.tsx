import { useCallback, useEffect, useState } from 'react'
import type { ChangeEvent } from 'react'
import Alert from '@mui/material/Alert'
import Autocomplete from '@mui/material/Autocomplete'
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
import Stack from '@mui/material/Stack'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import {
  createProduct,
  deleteProduct,
  updateProduct,
  uploadProductImage,
} from '../../api/adminProductApi'
import { getProducts } from '../../api/productApi'
import { getApiErrorMessage } from '../../api/apiError'
import type {
  Product,
  ProductCreateRequest,
  ProductImageRequest,
  ProductUpdateRequest,
} from '../../types/product'

interface ProductManagementProps {
  /** 呼叫它會讓右上角跳一則通知。實作在 App.tsx */
  onNotify: (message: string) => void
}

/**
 * 工作室欄位的建議清單。對照舊版 ProductManagement.vue:62-71 的 <datalist>。
 *
 * 是「建議」不是「限制」—— 清單裡沒有的品牌一樣可以自己打進去。
 */
const STUDIO_OPTIONS = [
  'Bandai (萬代)',
  'Banpresto (眼鏡廠)',
  'MegaHouse',
  'Good Smile Company (GSC)',
  'SEGA',
  'Taito',
  'Aniplex',
  'Kotobukiya (壽屋)',
]

/** 商品類型。value 是存進資料庫的值，label 是畫面上顯示的字 */
const TYPE_OPTIONS = [
  { value: 'figure', label: '公仔 (Figure)' },
  { value: 'model', label: '組裝模型 (Model)' },
  { value: 'prize', label: '景品 (Prize)' },
  { value: 'blindbox', label: '盒玩 (Blindbox)' },
]

/** 銷售標籤。第一個是空字串，代表「不給標籤」 */
const TAG_OPTIONS = [
  { value: '', label: '無' },
  { value: 'new', label: '新品 (NEW)' },
  { value: 'HOT', label: '熱銷 (HOT)' },
  { value: '預購', label: '預購' },
  { value: '現貨', label: '現貨' },
]

/**
 * 找出要顯示在表格裡的那張圖。
 *
 * 規則照舊版 ProductManagement.vue:211-222：
 * 先找標了 isMain 的那張，沒有就退而求其次用第一張，整個沒圖就回 null。
 *
 * `.find()` 回傳的是「找到的那個物件」或 undefined，不是 true / false。
 */
const getMainImagePath = (product: Product): string | null => {
  if (!product.images || product.images.length === 0) {
    return null
  }
  const main = product.images.find((image) => image.isMain)
  return main ? main.imagePath : product.images[0].imagePath
}

/**
 * 標籤要用什麼顏色。對照舊版的 getTagClass()，
 * 只是舊版回傳 CSS class 名稱，這裡回傳 MUI Chip 的顏色名。
 */
const getTagColor = (tag: string): 'info' | 'error' | 'warning' | 'success' | 'default' => {
  const lower = tag.toLowerCase().trim()
  if (lower === 'new' || lower === '新品') return 'info'
  if (lower === 'hot' || lower === '熱銷') return 'error'
  if (lower === '預購') return 'warning'
  if (lower === '現貨') return 'success'
  return 'default'
}

/**
 * 後台 → 商品管理。
 *
 * 跟 UserManagement 一樣放在 components/admin/ 而不是 views/ ——
 * 舊版是 Admin.vue 用 <component :is> 切出來的子元件，沒有自己的路由。
 */
function ProductManagement({ onNotify }: ProductManagementProps) {
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)

  /*
    刪除的確認視窗。跟 UserManagement 的 deleteTarget 同一套做法 ——
    存的不是 true / false，而是「哪一筆」：

      null      = 視窗關著
      某個 product = 視窗開著，而且正在問這一筆

    一個 state 同時回答了「開不開」和「是誰」，視窗裡才寫得出商品名稱。

    舊版 ProductManagement.vue:277 用的是瀏覽器內建的 confirm()，
    長相跟網站完全不搭而且不能改字，這裡照 UserManagement 改成 MUI Dialog。
  */
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null)
  /** 確定鈕按下去、API 還沒回來的那段時間，用來把按鈕變灰防止連點 */
  const [submitting, setSubmitting] = useState(false)

  /*
    表單視窗。新增和編輯共用同一個 Dialog（照舊版 ProductManagement.vue 的做法），
    所以要兩個 state 才講得清楚狀況：

      formOpen   = 視窗開著沒
      editTarget = 正在編輯誰。null 代表「這次是新增」

    舊版用的是 showModal + isEditMode 兩個布林，
    這裡第二個直接存那一筆商品，順便就有了 id（送 PUT 時要用）。

    「現在是不是編輯模式」不另外存 state —— 它從 editTarget 算得出來，
    就是你學過的「從別的 state 算得出來的，直接算不要存」。
  */
  const [formOpen, setFormOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<Product | null>(null)
  const isEditMode = editTarget !== null

  /*
    11 個欄位各一個 useState，跟 Register / Contact / UserManagement 一樣。

    ⚠️ price 和 stock 存的是「字串」不是數字 ——
    輸入框吐出來的 e.target.value 永遠是字串，就算 type="number" 也一樣
    （使用者可能正在刪到剩空字串，那一瞬間也不是合法的數字）。
    所以先原樣存著，等按儲存時再用 Number() 轉成數字送給後端。
  */
  const [formName, setFormName] = useState('')
  const [formStudio, setFormStudio] = useState('')
  const [formPrice, setFormPrice] = useState('')
  const [formStock, setFormStock] = useState('')
  const [formEstimatedArrival, setFormEstimatedArrival] = useState('')
  const [formType, setFormType] = useState('figure')
  const [formTag, setFormTag] = useState('')
  const [formScale, setFormScale] = useState('')
  const [formDimensions, setFormDimensions] = useState('')
  const [formMaterial, setFormMaterial] = useState('')
  const [formDescription, setFormDescription] = useState('')

  /*
    第 12 個欄位：這個商品的圖片集。

    型別是 ProductImageRequest[]（只有 imagePath 和 isMain）而不是 ProductImage[]，
    因為它最後是要送給後端的，而送出去的那份不帶 id ——
    後端收到 images 是把舊的整批刪掉再重寫，id 由它自己決定。
    所以從 product.images 填進來的時候要順手把 id 丟掉。

    ⚠️ 這是「視窗裡的暫存」，跟上面 11 個欄位一樣。
    在這裡加圖、刪圖、換主圖都只是改這個陣列，按取消就整個丟掉，
    真正寫進資料庫是按儲存的時候 —— 但那是第④d 塊，現在還沒做。
  */
  const [formImages, setFormImages] = useState<ProductImageRequest[]>([])

  /**
   * 圖片正在上傳中。跟 submitting 分開是因為兩件事可以各自進行 ——
   * 上傳的時候只要把上傳按鈕變灰，儲存按鈕沒必要跟著鎖。
   */
  const [uploading, setUploading] = useState(false)

  /*
    抓列表拉成獨立的函式，因為之後②刪除、③儲存成功後都要再抓一次。

    它被寫進下面 useEffect 的依賴陣列，所以要用 useCallback 包起來 ——
    不包的話每次重新渲染都是一個新的函式，useEffect 會以為依賴變了而重跑。
    這就是你在 UserManagement 收斂出的那兩步判準。
  */
  const loadProducts = useCallback(async () => {
    try {
      setLoading(true)
      setFetchError(null)
      const data = await getProducts()
      setProducts(data)
    } catch (err) {
      setFetchError(getApiErrorMessage(err))
      onNotify('無法獲取商品列表，請稍後再試')
    } finally {
      setLoading(false)
    }
  }, [onNotify])

  useEffect(() => {
    loadProducts()
  }, [loadProducts])

  /**
   * 確認視窗按下「確定刪除」才會跑到這裡。
   *
   * 跟 UserManagement 的 handleConfirmDelete 幾乎一樣，
   * 差別只有中間呼叫的是 deleteProduct，而且商品的 id 是字串不是數字。
   */
  const handleConfirmDelete = async () => {
    // deleteTarget 的型別是 Product | null，不先擋掉 null 下面不能寫 deleteTarget.id
    if (!deleteTarget) return

    try {
      setSubmitting(true)
      await deleteProduct(deleteTarget.id)
      onNotify(`商品「${deleteTarget.name}」已刪除`)
      setDeleteTarget(null)
      // 重抓一次，刪掉的那一列才會從表格消失
      await loadProducts()
    } catch (err) {
      onNotify(getApiErrorMessage(err))
    } finally {
      // 放 finally，失敗時按鈕才不會永遠卡在灰色
      setSubmitting(false)
    }
  }

  /**
   * 按「新增商品」：把 11 個欄位清空，editTarget 設成 null 代表新增模式。
   *
   * 要清空是因為這些 state 不會自己歸零 ——
   * 不清的話，上次編輯某個商品留下的資料會出現在新增視窗裡。
   */
  const handleOpenAdd = () => {
    setFormName('')
    setFormStudio('')
    setFormPrice('')
    setFormStock('')
    setFormEstimatedArrival('')
    setFormType('figure')
    setFormTag('')
    setFormScale('')
    setFormDimensions('')
    setFormMaterial('')
    setFormDescription('')
    // 新的商品當然還沒有圖片，清成空陣列
    setFormImages([])
    setEditTarget(null)
    setFormOpen(true)
  }

  /**
   * 按某一列的「編輯」：把那一筆的現有資料填進 11 個欄位。
   *
   * 跟 handleOpenAdd 剛好相反 —— 新增是清空，編輯是填入。
   *
   * 數字欄位要 String() 轉回字串，因為 state 存的是字串（見上面的註解）。
   * 其他欄位補 `|| ''` 是因為資料庫裡可能是 null，
   * 而 TextField 的 value 收到 null 會從「受控」變「不受控」，React 會警告。
   */
  const handleOpenEdit = (product: Product) => {
    setFormName(product.name || '')
    setFormStudio(product.studio || '')
    setFormPrice(String(product.price ?? ''))
    setFormStock(String(product.stock ?? ''))
    setFormEstimatedArrival(product.estimatedArrival || '')
    setFormType(product.type || 'figure')
    setFormTag(product.tag || '')
    setFormScale(product.scale || '')
    setFormDimensions(product.dimensions || '')
    setFormMaterial(product.material || '')
    setFormDescription(product.description || '')
    /*
      把現有圖片填進暫存陣列。

      這裡的 .map() 不是為了畫畫面，是為了「換一種型別」——
      product.images 的每一筆是 ProductImage（有 id），
      我們要的是 ProductImageRequest（只有 imagePath 和 isMain），
      所以挑出這兩個欄位重新組一個物件，id 就被丟掉了。

      不能直接寫 setFormImages(product.images)，那樣存進去的物件身上還帶著 id。

      ?? [] 是因為資料庫裡可能根本沒有 images（後端回 null），
      而 null 不能 .map()，下面畫縮圖時會整個爆掉。
    */
    setFormImages(
      product.images?.map((image) => ({
        imagePath: image.imagePath,
        isMain: image.isMain,
      })) ?? [],
    )
    setEditTarget(product)
    setFormOpen(true)
  }

  /**
   * 選了檔案之後跑這裡。對照舊版 ProductManagement.vue:293-327。
   *
   * 這是整個商品管理唯一一支「送檔案」而不是送 JSON 的 API。
   * 包 FormData 的細節在 adminProductApi.ts:46，這裡只負責拿到檔案和處理結果。
   *
   * event.target 就是那個 <input type="file">，它的 .files 是一個清單
   * （因為 input 可以設定多選），我們只收一張，所以取 [0]。
   * 使用者按了「選擇檔案」又按取消的話 files 會是空的，所以要擋一下。
   *
   * ⚠️ 這支會真的把檔案寫到伺服器硬碟上，是 ④a~④c 裡唯一有副作用的動作。
   * 但商品本身還沒變 —— 回傳的路徑只是先放進 formImages 排隊，
   * 要按儲存才會跟著 ④d 那行 images: formImages 一起寫進資料庫。
   * 舊版 :322 那句「圖片已加入列表！記得按儲存喔」講的就是這件事。
   */
  const handleFileUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    /*
      先把 input 本人接住。
      下面 await 完之後才要用到它，而那時候再去讀 event.target 不一定還可靠，
      先存成變數最保險。
    */
    const input = event.target
    const file = input.files?.[0]
    if (!file) return

    try {
      setUploading(true)
      // 回傳的是後端存好之後給的路徑，像 "/image/9f3c....jpg"
      const imagePath = await uploadProductImage(file)

      setFormImages((prev) => [
        ...prev,
        // 第一張自動當主圖，之後的都是附圖。規則照舊版 :311
        { imagePath, isMain: prev.length === 0 },
      ])
      onNotify('圖片已加入列表！記得按儲存喔')
    } catch (err) {
      onNotify(getApiErrorMessage(err))
    } finally {
      setUploading(false)
      /*
        把 input 清空。

        不清的話，同一個檔案選第二次不會觸發 onChange ——
        瀏覽器認為「值沒有變」就不通知你，於是看起來像當掉。
        這是 <input type="file"> 特有的坑，一般輸入框沒這問題。
      */
      input.value = ''
    }
  }

  /**
   * 把某一張設成主圖。對照舊版 ProductManagement.vue:339-344。
   *
   * 舊版分兩步做：先 forEach 把所有 isMain 設成 false，再把點到的那張設成 true。
   * 這裡用一次 map 就解決 —— 每一張的 isMain 都重算一次：
   * 「你的路徑是不是我剛點的那個」，是就 true，不是就 false。
   * 比較的結果本身就是 true / false，所以不用寫三元運算子。
   *
   * { ...image, isMain: ... } 是你學過的「複製所有欄位再覆蓋其中一個」，
   * imagePath 原封不動帶過來，只有 isMain 被換掉。
   *
   * ⚠️ 只改 formImages 這個暫存陣列，沒有打任何 API。
   */
  const handleSetMainImage = (imagePath: string) => {
    setFormImages((prev) =>
      prev.map((image) => ({ ...image, isMain: image.imagePath === imagePath })),
    )
  }

  /**
   * 從清單移掉某一張。對照舊版 ProductManagement.vue:329-337。
   *
   * 舊版用 splice 直接在原陣列上挖掉一格，這裡用 filter 產生一個新陣列 ——
   * React 的 state 不能直接改，要給它一個新的它才知道畫面要重畫。
   *
   * 後面那段是舊版也有的補救：如果刪掉的剛好是主圖，
   * 這個商品就會變成「有圖但沒有主圖」，表格的縮圖只能退而求其次拿第一張。
   * 所以補一張上來，規則跟舊版一樣 —— 剩下的第一張接手。
   */
  const handleRemoveImage = (imagePath: string) => {
    setFormImages((prev) => {
      const next = prev.filter((image) => image.imagePath !== imagePath)

      // .some() 回傳 true / false：「還有沒有任何一張是主圖」
      if (next.length > 0 && !next.some((image) => image.isMain)) {
        // next 是 filter 生出來的新陣列，不是 prev 本人，所以這裡改它是安全的
        next[0] = { ...next[0], isMain: true }
      }

      return next
    })
  }

  /**
   * 表單按「儲存」。新增和編輯走的是同一個函式，
   * 只有最後呼叫哪支 API 不一樣 —— 這就是共用一個 Dialog 的好處。
   */
  const handleSave = async () => {
    /*
      送出前自己擋一次必填。
      TextField 的 required 只是畫面上那顆星號，它要配 <form> 的送出才會真的擋，
      這裡沒有用 <form>，所以必須自己檢查。
    */
    if (!formName.trim()) {
      onNotify('商品名稱為必填')
      return
    }

    /*
      字串轉數字。Number('') 會得到 0，Number('abc') 會得到 NaN，
      兩種都不該送出去，所以用 Number.isNaN 擋掉後者、用 trim 的空值擋掉前者。
    */
    const price = Number(formPrice)
    const stock = Number(formStock)
    if (!formPrice.trim() || Number.isNaN(price) || price < 0) {
      onNotify('價格必須是 0 或正整數')
      return
    }
    if (!formStock.trim() || Number.isNaN(stock) || stock < 0) {
      onNotify('庫存必須是 0 或正整數')
      return
    }

    /*
      空字串轉成 undefined，axios 轉 JSON 時會把這些欄位整個拿掉，後端收到 null
      就當成「這次不改」。tag 是例外 —— 空字串就是「無標籤」這個有效選項。

      ⚠️ images 的規則跟上面這些欄位完全不同，要特別小心。

      其他欄位是「沒送就是不改」，但 images 一旦送出去，
      後端就會把這個商品原本的圖片全部刪掉、再照你送的這份重寫一次。
      所以送什麼就是什麼 —— 送一個空陣列，等於把圖片清光。

      這正是 ④a~④c 在視窗裡刪圖、換主圖之後，必須靠這一行才會真的生效的原因；
      也是在做完這一行之前，不管在視窗裡怎麼亂按都動不到資料庫的原因。

      formImages 本來就是從 product.images 填進來的，
      沒去動它的話送出去的還是原本那份，結果不變。
    */
    const payload: ProductCreateRequest | ProductUpdateRequest = {
      name: formName.trim(),
      price,
      stock,
      studio: formStudio.trim() || undefined,
      estimatedArrival: formEstimatedArrival.trim() || undefined,
      type: formType || undefined,
      tag: formTag,
      scale: formScale.trim() || undefined,
      dimensions: formDimensions.trim() || undefined,
      material: formMaterial.trim() || undefined,
      description: formDescription.trim() || undefined,
      images: formImages,
    }

    try {
      setSubmitting(true)
      if (editTarget) {
        const updated = await updateProduct(editTarget.id, payload)
        onNotify(`商品「${updated.name}」已更新`)
      } else {
        const created = await createProduct(payload as ProductCreateRequest)
        onNotify(`商品「${created.name}」已新增`)
      }
      setFormOpen(false)
      // 重抓一次，表格才會跟著變
      await loadProducts()
    } catch (err) {
      onNotify(getApiErrorMessage(err))
    } finally {
      setSubmitting(false)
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
      <Stack
        direction="row"
        sx={{ mb: 3, justifyContent: 'space-between', alignItems: 'center' }}
      >
        <Typography variant="h5" sx={{ fontWeight: 700 }}>
          商品管理
        </Typography>
        <Button variant="contained" onClick={handleOpenAdd}>
          新增商品
        </Button>
      </Stack>

      <TableContainer component={Paper} variant="outlined">
        <Table>
          <TableHead>
            <TableRow sx={{ bgcolor: 'grey.100' }}>
              <TableCell sx={{ width: 80 }}>圖片</TableCell>
              <TableCell>名稱</TableCell>
              <TableCell>工作室</TableCell>
              <TableCell>分類</TableCell>
              <TableCell>標籤</TableCell>
              <TableCell align="right">價格</TableCell>
              <TableCell align="right">庫存</TableCell>
              <TableCell align="right">操作</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {products.length === 0 ? (
              <TableRow>
                {/* colSpan 讓這一格橫跨八個欄位，文字才能置中在整個表格 */}
                <TableCell colSpan={8} align="center" sx={{ py: 5 }}>
                  <Typography color="text.secondary">目前沒有商品</Typography>
                </TableCell>
              </TableRow>
            ) : (
              products.map((product) => {
                // map 這裡改用大括號 + return，是為了先算出主圖再畫
                const imagePath = getMainImagePath(product)

                return (
                  <TableRow key={product.id} hover>
                    <TableCell>
                      {imagePath ? (
                        /*
                          Box component="img" = 畫出來是 <img>，但可以用 sx 寫樣式。
                          objectFit: 'contain' 讓圖片完整塞進 56x56 不被裁切，
                          直式橫式的商品圖才不會變形。
                        */
                        <Box
                          component="img"
                          src={imagePath}
                          alt={product.name}
                          sx={{
                            width: 56,
                            height: 56,
                            objectFit: 'contain',
                            borderRadius: 1,
                            bgcolor: 'grey.50',
                          }}
                        />
                      ) : (
                        <Box
                          sx={{
                            width: 56,
                            height: 56,
                            borderRadius: 1,
                            bgcolor: 'grey.100',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Typography variant="caption" color="text.secondary">
                            無圖
                          </Typography>
                        </Box>
                      )}
                    </TableCell>
                    <TableCell>{product.name}</TableCell>
                    {/* 工作室可能是空的，舊版就是沒填顯示一個橫槓 */}
                    <TableCell>{product.studio || '-'}</TableCell>
                    <TableCell>{product.type}</TableCell>
                    <TableCell>
                      {product.tag ? (
                        <Chip size="small" label={product.tag} color={getTagColor(product.tag)} />
                      ) : null}
                    </TableCell>
                    {/*
                      toLocaleString() 把 1990 變成 "1,990"，自動加千分位逗號。
                      舊版 ProductManagement.vue:34 用的也是這個。
                    */}
                    <TableCell align="right">NT$ {product.price.toLocaleString()}</TableCell>
                    <TableCell align="right">{product.stock}</TableCell>
                    <TableCell align="right">
                      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                        <Button
                          size="small"
                          variant="outlined"
                          // 包一層箭頭函式，才是「被按的時候才拿這一筆去跑」
                          onClick={() => handleOpenEdit(product)}
                        >
                          編輯
                        </Button>
                        <Button
                          size="small"
                          variant="outlined"
                          color="error"
                          // 不是「現在就刪」，是「被按的時候才把這一筆存進 deleteTarget」
                          onClick={() => setDeleteTarget(product)}
                        >
                          刪除
                        </Button>
                      </Stack>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/*
        刪除的確認視窗。它從頭到尾都寫在這裡、一直存在，
        open 是 true 才顯示出來 —— 不是按下按鈕的時候才「叫出」一個視窗。

        刪除是救不回來的（連同商品的圖片一起被後端級聯刪除），
        所以確定鈕用 color="error" 染紅，文案也寫明「無法復原」。
      */}
      <Dialog open={deleteTarget !== null} onClose={() => setDeleteTarget(null)}>
        <DialogTitle>確認刪除</DialogTitle>
        <DialogContent>
          <DialogContentText>
            確定要刪除商品「{deleteTarget?.name}」嗎？此操作無法復原。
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
        新增 / 編輯共用的表單視窗。

        標題用 isEditMode 切換，底下的欄位兩種模式完全一樣 ——
        差別只在打開時填什麼（handleOpenAdd 清空 / handleOpenEdit 填入）
        和儲存時呼叫哪支 API。
      */}
      <Dialog open={formOpen} onClose={() => setFormOpen(false)} fullWidth maxWidth="md">
        <DialogTitle>{isEditMode ? '編輯商品' : '新增商品'}</DialogTitle>
        <DialogContent>
          <Typography variant="subtitle2" sx={{ mt: 2, mb: 1, fontWeight: 700 }}>
            📦 基本資訊
          </Typography>

          {/*
            Stack 預設直向排，spacing 是每一列之間的間距。
            裡面再包 direction="row" 的 Stack 就是「這幾個欄位排成一橫列」，
            對照舊版的 <div class="form-row">。
          */}
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="商品名稱"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                required
                fullWidth
                placeholder="例如：海賊王 魯夫"
              />
              {/*
                Autocomplete 對應舊版的 <input list> + <datalist>：
                一個可以打字、同時會跳出建議清單的輸入框。

                freeSolo = 清單以外的值也能用（不加的話只能從八個品牌裡選）。
                它有兩套 onChange：
                  onInputChange → 使用者「打字」時觸發，這才是我們要的
                  onChange      → 使用者「選中清單裡某一項」時觸發
                兩個都要接，不然自己打的字存不進去。
              */}
              <Autocomplete
                freeSolo
                options={STUDIO_OPTIONS}
                value={formStudio}
                onChange={(_event, newValue) => setFormStudio(newValue || '')}
                onInputChange={(_event, newValue) => setFormStudio(newValue)}
                fullWidth
                renderInput={(params) => (
                  <TextField {...params} label="工作室/品牌" placeholder="選擇或輸入品牌..." />
                )}
              />
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="價格"
                type="number"
                value={formPrice}
                onChange={(e) => setFormPrice(e.target.value)}
                required
                fullWidth
              />
              <TextField
                label="庫存"
                type="number"
                value={formStock}
                onChange={(e) => setFormStock(e.target.value)}
                required
                fullWidth
              />
              <TextField
                label="預計出貨"
                value={formEstimatedArrival}
                onChange={(e) => setFormEstimatedArrival(e.target.value)}
                fullWidth
                placeholder="例如：2025 Q3"
              />
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              {/*
                TextField 加上 select 就變成下拉選單，對照舊版的 <select>。
                選項用 map 把 TYPE_OPTIONS 畫成一排 MenuItem。
                key 用 value 是因為它唯一而且穩定。
              */}
              <TextField
                select
                label="商品類型"
                value={formType}
                onChange={(e) => setFormType(e.target.value)}
                fullWidth
              >
                {TYPE_OPTIONS.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                label="銷售標籤"
                value={formTag}
                onChange={(e) => setFormTag(e.target.value)}
                fullWidth
              >
                {TAG_OPTIONS.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </TextField>
            </Stack>
          </Stack>

          {/*
            商品圖片集。對照舊版 ProductManagement.vue:114-131。

            ⚠️ 目前只有「顯示」（第④a 塊）——
            設為主圖、刪除、上傳是 ④b / ④c，儲存時真的送出去是 ④d。
          */}
          <Typography variant="subtitle2" sx={{ mt: 4, mb: 1, fontWeight: 700 }}>
            🖼️ 商品圖片集
          </Typography>

          {formImages.length === 0 ? (
            /*
              空狀態。新增商品時一定會看到這個，編輯沒有圖的舊商品也會。
              跟表格的空狀態同一個用意：畫面不要留一塊莫名其妙的空白。
            */
            <Alert severity="info" variant="outlined">
              這個商品目前沒有圖片
            </Alert>
          ) : (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
              {formImages.map((image) => (
                /*
                  key 用 imagePath 不用 index ——
                  同一個商品不會有兩張路徑一模一樣的圖，所以它夠唯一；
                  而且 ④b 要做刪除和換主圖，清單會變動，
                  這種時候用 index 當 key 會讓 React 對錯人（你學過的那條）。
                */
                <Box key={image.imagePath} sx={{ width: 110 }}>
                  <Box
                    sx={{
                      position: 'relative',
                      width: 110,
                      height: 110,
                      borderRadius: 1,
                      overflow: 'hidden',
                      /*
                        主圖的外框。這就是舊版 :118 那個 :class="{ 'is-main': img.isMain }" ——
                        Vue 是切換 CSS class，這裡直接把條件寫在樣式值裡面。
                      */
                      border: image.isMain ? '3px solid' : '1px solid',
                      borderColor: image.isMain ? 'primary.main' : 'grey.300',
                    }}
                  >
                    <Box
                      component="img"
                      src={image.imagePath}
                      alt="商品圖片"
                      sx={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'contain',
                        bgcolor: 'grey.50',
                      }}
                    />
                    {/* 主圖才掛這個標籤。&& 的意思是「左邊成立才畫右邊」，不成立就什麼都不畫 */}
                    {image.isMain && (
                      <Chip
                        label="主圖"
                        color="primary"
                        size="small"
                        sx={{ position: 'absolute', left: 4, bottom: 4 }}
                      />
                    )}
                  </Box>

                  {/*
                    縮圖底下的兩顆小按鈕。

                    「設為主圖」只有非主圖才畫 —— 已經是主圖了還給你按沒有意義，
                    這點照舊版 :121 的 v-if="!img.isMain"。
                  */}
                  <Stack direction="row" sx={{ mt: 0.5, justifyContent: 'center' }}>
                    {!image.isMain && (
                      <Button
                        size="small"
                        sx={{ minWidth: 0, px: 0.5, fontSize: 11 }}
                        onClick={() => handleSetMainImage(image.imagePath)}
                      >
                        設為主圖
                      </Button>
                    )}
                    <Button
                      size="small"
                      color="error"
                      sx={{ minWidth: 0, px: 0.5, fontSize: 11 }}
                      onClick={() => handleRemoveImage(image.imagePath)}
                    >
                      刪除
                    </Button>
                  </Stack>
                </Box>
              ))}
            </Box>
          )}

          {/*
            上傳區。對照舊版 ProductManagement.vue:129-131 的 <input type="file">。

            這裡用的是 MUI 的標準做法：按鈕本身寫成 component="label"，
            把真正的 <input type="file"> 藏在它裡面（hidden）。
            原生的檔案選擇框長相醜又改不動，所以大家都是「點 label 等於點 input」
            這樣借用按鈕的外觀。hidden 只是不畫出來，功能完全正常。
          */}
          <Button
            component="label"
            variant="outlined"
            size="small"
            disabled={uploading}
            sx={{ mt: 1.5 }}
          >
            {uploading ? '上傳中…' : '選擇圖片上傳'}
            <input type="file" accept="image/*" hidden onChange={handleFileUpload} />
          </Button>

          {/*
            ⚠️ 暫時的教學對照，看完就刪 ⚠️

            跟上面那顆按鈕是「完全同一個東西」，差別只有兩點：
              1. 上面那個 <input> 有 hidden，這個沒有 → 所以你看得到它原本長怎樣
              2. 上面那個被 <Button component="label"> 包住借了外觀，這個沒人包

            兩個都接同一支 handleFileUpload，功能一模一樣，用哪個上傳結果都相同。
            這就是為什麼大家寧可把它藏起來借按鈕的皮 —— 原生長相醜、各家瀏覽器還不一樣。

            要刪的話只要刪掉這整段 Box（從這個註解到下面的 </Box>）。
          */}
          <Box sx={{ mt: 2, p: 1.5, border: '1px dashed', borderColor: 'warning.main' }}>
            <Typography variant="caption" sx={{ display: 'block', mb: 1 }}>
              ⚠️ 教學對照：下面是同一個 input，沒有 hidden、也沒有被按鈕包住的原生長相
            </Typography>
            <input type="file" accept="image/*" onChange={handleFileUpload} />
          </Box>

          <Typography variant="subtitle2" sx={{ mt: 4, mb: 1, fontWeight: 700 }}>
            📏 規格詳情 (選填)
          </Typography>

          <Stack spacing={2} sx={{ mt: 1 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="比例"
                value={formScale}
                onChange={(e) => setFormScale(e.target.value)}
                fullWidth
                placeholder="例如：1/6"
              />
              <TextField
                label="尺寸"
                value={formDimensions}
                onChange={(e) => setFormDimensions(e.target.value)}
                fullWidth
                placeholder="例如：H:30cm"
              />
              <TextField
                label="材質"
                value={formMaterial}
                onChange={(e) => setFormMaterial(e.target.value)}
                fullWidth
                placeholder="例如：PVC, 樹脂"
              />
            </Stack>

            {/* multiline + rows 讓它變成可以打好幾行的大方塊，對照舊版的 <textarea> */}
            <TextField
              label="商品描述"
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              multiline
              rows={3}
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFormOpen(false)} disabled={submitting}>
            取消
          </Button>
          <Button onClick={handleSave} variant="contained" disabled={submitting}>
            {submitting ? '儲存中…' : '儲存'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

export default ProductManagement
