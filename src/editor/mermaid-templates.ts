/**
 * Mermaid テンプレート集。
 *
 * 各グラフ種の機能を網羅的に使った複雑なオリジナルテンプレートを定義する。
 * 公式ドキュメントの単純なサンプルではなく、実用的な機能を盛り込んだ内容とする。
 *
 * テンプレート選択ドロップダウンからグラフ種を選び、「適用」でテキストエリアの
 * 内容をテンプレートに置き換える。既存内容がある場合は確認ダイアログを挟む。
 */

/** テンプレート1件の定義。 */
export interface MermaidTemplate {
  /** ドロップダウン表示名。 */
  label: string;
  /** テンプレート本文（Mermaid ソースコード）。 */
  source: string;
}

/**
 * 全テンプレートのリスト。
 * ドロップダウンの表示順序はここでの配列順序に従う。
 */
export const MERMAID_TEMPLATES: MermaidTemplate[] = [
  {
    label: "Flowchart",
    source: `flowchart TD
    %% --- ノードの形状とラベル ---
    A([開始]) --> B[入力処理]
    B --> C{入力値は有効?}
    C -->|Yes| D[データベースへ保存]
    C -->|No| E[/エラーを表示/]
    E --> B

    %% --- サブグラフ（グループ化） ---
    subgraph DB層
        D --> F[(MySQL)]
        D --> G[(Redis)]
    end

    %% --- リンクテキストと矢印の種類 ---
    F -.同期.-> G
    G ==高速応答==> H[/結果をJSONで返す/]

    %% --- 分岐の合流 ---
    H --> I{キャッシュ命中?}
    I -->|Hit| J[キャッシュから返却]
    I -->|Miss| K[DBから再取得]
    J --> L([終了])
    K --> L

    %% --- スタイル定義（classDef + class） ---
    classDef success fill:#d4edda,stroke:#28a745,stroke-width:2px,color:#155724
    classDef error fill:#f8d7da,stroke:#dc3545,stroke-width:2px,color:#721c24
    classDef neutral fill:#cce5ff,stroke:#007bff,stroke-width:1px,color:#004085

    class D,F,G success
    class E error
    class A,B,L neutral

    %% --- リンクスタイル（線の色を個別指定） ---
    linkStyle 5 stroke:#ff6b6b,stroke-width:3px,stroke-dasharray: 5 5
    linkStyle 6 stroke:#51cf66,stroke-width:4px`,
  },
  {
    label: "Sequence Diagram",
    source: `sequenceDiagram
    autonumber
    participant U as ユーザー
    participant F as フロントエンド
    participant A as APIサーバー
    participant DB as データベース
    participant M as メールサービス

    %% --- 初期化 ---
    U->>F: ログイン画面を開く
    F-->>U: ログインフォーム表示

    %% --- 認証フロー ---
    U->>F: 認証情報を入力・送信
    F->>A: POST /auth/login {email, password}
    activate A
    A->>DB: ユーザー照会
    activate DB
    DB-->>A: ユーザーレコード
    deactivate DB

    alt 認証成功
        A->>M: ウェルカムメール送信
        activate M
        M-->>A: 送信完了
        deactivate M
        A-->>F: 200 OK {token, refreshToken}
        F-->>U: ダッシュボードへ遷移
    else 認証失敗
        A-->>F: 401 Unauthorized
        F-->>U: エラーメッセージ表示
    end
    deactivate A

    %% --- ループ処理（トークンリフレッシュ） ---
    loop トークン有効期限チェック
        F->>A: GET /auth/refresh
        A-->>F: 新しいトークン
    end

    %% --- 並行処理 ---
    par データの事前取得
        F->>A: GET /profile
        A-->>F: プロフィールデータ
    and 通知の取得
        F->>A: GET /notifications
        A-->>F: 通知リスト
    end

    %% --- ノート（注釈） ---
    Note over U,F: HTTPS通信で暗号化
    Note right of A: レート制限あり<br/>100req/min
    Note over F,A: 通信失敗時は3回リトライ`,
  },
  {
    label: "Class Diagram",
    source: `classDiagram
    direction TB

    %% --- 抽象基底クラス（<<abstract>> ステレオタイプ） ---
    class Shape {
        <<abstract>>
        #color: Color
        #position: Point
        +area() float *
        +perimeter() float *
        +move(dx: float, dy: float) void
        +create(type: string) Shape $
    }

    %% --- 具象クラス ---
    class Circle {
        -radius: float
        +area() float
        +perimeter() float
        +scale(factor: float) void
    }

    class Rectangle {
        -width: float
        -height: float
        +area() float
        +perimeter() float
        +isSquare() bool
    }

    class Square {
        +setSide(side: float) void
    }

    %% --- 関連クラス ---
    class Color {
        +red: int
        +green: int
        +blue: int
        +toHex() string
        +fromHex(hex: string) Color $
    }

    class Canvas {
        -shapes: List~Shape~
        +add(shape: Shape) void
        +remove(shape: Shape) void
        +render() void
        +getTotalArea() float
    }

    class Point {
        +x: float
        +y: float
        +distanceTo(other: Point) float
    }

    %% --- 継承（汎化） ---
    Shape <|-- Circle
    Shape <|-- Rectangle
    Rectangle <|-- Square

    %% --- コンポジション（強い所有） ---
    Canvas *-- Shape : contains
    Shape *-- Point : has

    %% --- 集約（弱い所有） ---
    Shape o-- Color : uses

    %% --- 依存関係 ---
    Shape ..> Color : references

    %% --- インターフェース実装の注記 ---
    note for Shape "抽象クラス: area() と<br/>perimeter() は必須実装"
    note for Square "正方形は長方形の特殊形態<br/>width == height を保証"
    note for Canvas "図形を管理するルートコンテナ"`,
  },
  {
    label: "State Diagram",
    source: `stateDiagram-v2
    [*] --> Idle

    %% --- 通常遷移 ---
    Idle --> Loading : データ取得開始
    Loading --> Success : 取得成功
    Loading --> Error : 取得失敗
    Loading --> Cancelled : キャンセル

    %% --- エラーからの回復 ---
    Error --> Idle : リトライ
    Error --> [*] : 致命的エラー

    %% --- 成功後の状態 ---
    Success --> Displaying : レンダリング開始
    Displaying --> Idle : 完了

    %% --- キャンセル処理 ---
    Cancelled --> Idle

    %% --- 複合状態（ネスト） ---
    state Loading {
        [*] --> Connecting
        Connecting --> Fetching : 接続確立
        Fetching --> Parsing : データ受信完了
        Parsing --> [*] : 解析完了
        Connecting --> Connecting : タイムアウト再接続

        state Parsing {
            [*] --> Validate
            Validate --> Transform
            Transform --> [*]
        }
    }

    %% --- 並行状態（-- でセクションを分割） ---
    state Operating {
        [*] --> Active
        Active --> Active : データ処理中
        --
        [*] --> Listening
        Listening --> Listening : イベント待機
    }

    Success --> Operating : アクティブモードへ
    Operating --> Idle : 終了

    %% --- フォーク・ジョイン（分岐と合流） ---
    state fork_state <<fork>>
    Idle --> fork_state
    fork_state --> FastPath : 高速パス
    fork_state --> SlowPath : 低速パス

    state join_state <<join>>
    FastPath --> join_state
    SlowPath --> join_state
    join_state --> [*]

    %% --- ノート ---
    note right of Loading : ネットワーク通信中<br/>タイムアウト30秒
    note right of Error : エラーコードに応じて<br/>リトライ可否を判定
    note left of Operating : 2つの状態が<br/>並行して動作する`,
  },
  {
    label: "Entity Relationship",
    source: `erDiagram
    %% --- エンティティ定義 ---
    CUSTOMER ||--o{ ORDER : "places"
    ORDER ||--|{ LINE_ITEM : "contains"
    ORDER ||--|| PAYMENT : "has"
    CUSTOMER ||--o{ ADDRESS : "has"
    PRODUCT ||--o{ LINE_ITEM : "referenced by"
    CATEGORY ||--o{ PRODUCT : "categorizes"
    SUPPLIER ||--o{ PRODUCT : "supplies"

    %% --- エンティティ詳細 ---
    CUSTOMER {
        bigint id PK "顧客ID"
        varchar email UK "メール（一意）"
        varchar name "氏名"
        varchar phone "電話番号"
        timestamp created_at "登録日時"
        boolean is_active "有効フラグ"
    }

    ORDER {
        bigint id PK "注文ID"
        bigint customer_id FK "顧客ID"
        decimal total_amount "合計金額"
        varchar status "注文ステータス"
        timestamp ordered_at "注文日時"
        text shipping_address "配送先"
    }

    LINE_ITEM {
        bigint id PK "明細ID"
        bigint order_id FK "注文ID"
        bigint product_id FK "商品ID"
        int quantity "数量"
        decimal unit_price "単価"
    }

    PRODUCT {
        bigint id PK "商品ID"
        bigint category_id FK "カテゴリID"
        bigint supplier_id FK "仕入先ID"
        varchar name "商品名"
        text description "説明"
        decimal price "価格"
        int stock "在庫数"
        varchar sku UK "SKU"
    }

    CATEGORY {
        int id PK "カテゴリID"
        varchar name UK "カテゴリ名"
        int parent_id FK "親カテゴリ"
    }

    PAYMENT {
        bigint id PK "決済ID"
        bigint order_id FK "注文ID"
        varchar method "決済方法"
        decimal amount "決済額"
        varchar status "決済状態"
        timestamp paid_at "決済日時"
    }

    ADDRESS {
        bigint id PK "住所ID"
        bigint customer_id FK "顧客ID"
        varchar postal "郵便番号"
        varchar prefecture "都道府県"
        varchar city "市区町村"
        boolean is_default "デフォルト住所"
    }

    SUPPLIER {
        bigint id PK "仕入先ID"
        varchar name "仕入先名"
        varchar contact_email "連絡先"
        varchar country "国"
    }`,
  },
  {
    label: "Gantt Chart",
    source: `gantt
    title システム移行プロジェクト計画
    dateFormat YYYY-MM-DD
    axisFormat %m/%d

    %% --- セクション1: 要件・設計 ---
    section 要件・設計
        要件ヒアリング        :a1, 2025-01-06, 10d
        要件定義書作成         :a2, after a1, 7d
        UI/UXデザイン         :a3, after a1, 14d
        アーキテクチャ設計     :a4, after a2, 10d
        設計レビュー           :milestone, a5, after a4, 0d

    %% --- セクション2: 開発 ---
    section 開発
        バックエンド開発       :b1, after a5, 30d
        フロントエンド開発     :b2, after a3, 25d
        DBマイグレーション     :b3, after a5, 10d
        API連携               :b4, after b1, 12d
        中間レビュー           :milestone, b5, after b4, 0d

    %% --- セクション3: テスト ---
    section テスト・QA
        単体テスト             :c1, after b2, 10d
        結合テスト             :c2, after c1, 14d
        負荷テスト             :c3, after c1, 7d
        ユーザー受け入れテスト :c4, after c2, 10d
        バグ修正サイクル       :c5, after c2, 14d

    %% --- セクション4: リリース ---
    section リリース・運用
        本番デプロイ準備       :d1, after c4, 5d
        リハーサル             :d2, after d1, 3d
        カットオーバー         :milestone, crit, d3, after d2, 0d
        運用引き継ぎ           :d4, after d3, 7d

    %% --- 除外日（祝日・休日） ---
    excludes weekends
    excludes 2025-01-13, 2025-02-11, 2025-03-21`,
  },
  {
    label: "Pie Chart",
    source: `pie showData
    title 2025年 開発言語シェア（架空データ）
    "TypeScript" : 38.5
    "Python"     : 24.2
    "Rust"       : 15.8
    "Go"         : 11.3
    "Kotlin"     : 6.7
    "その他"     : 3.5`,
  },
  {
    label: "Git Graph",
    source: `gitGraph
    commit id: "init"
    commit id: "setup CI"
    commit id: "add models"

    %% --- 機能ブランチ1 ---
    branch feature/auth
    checkout feature/auth
    commit id: "login form"
    commit id: "session handling"
    commit id: "auth tests"

    %% --- メインに戻って別機能 ---
    checkout main
    branch feature/api
    checkout feature/api
    commit id: "REST endpoints"
    commit id: "validation"

    %% --- auth を先にマージ ---
    checkout main
    merge feature/auth id: "merge auth" tag: "v0.2.0"

    %% --- API ブランチで追加作業 ---
    checkout feature/api
    commit id: "rate limiting"
    commit id: "error handling"

    %% --- ホットフィックス ---
    checkout main
    branch hotfix/security
    commit id: "fix XSS vuln"
    checkout main
    merge hotfix/security id: "hotfix" tag: "v0.2.1"

    %% --- API をマージ ---
    merge feature/api id: "merge api"

    %% --- リリース ---
    commit id: "docs update"
    commit id: "release prep" tag: "v1.0.0"
    commit id: "post-release cleanup"`,
  },
  {
    label: "Mindmap",
    source: `mindmap
    root((ソフトウェア<br/>アーキテクチャ))
        ;; === フロントエンド ===
        フロントエンド
            フレームワーク
                React
                Vue
                Svelte
            スタイリング
                Tailwind CSS
                CSS in JS
            状態管理
                Redux
                Zustand
                Pinia

        ;; === バックエンド ===
        バックエンド
            言語
                TypeScript
                Rust
                Go
                Python
            フレームワーク
                Express
                Actix
                FastAPI
            データ層
                PostgreSQL
                MongoDB
                Redis

        ;; === インフラ ===
        インフラ・DevOps
            コンテナ
                Docker
                Kubernetes
            CI/CD
                GitHub Actions
                GitLab CI
            監視
                Prometheus
                Grafana

        ;; === 品質保証 ===
        品質保証
            テスト
                Unit Test
                Integration Test
                E2E Test
            セキュリティ
                認証・認可
                暗号化
                監査ログ`,
  },
  {
    label: "Timeline",
    source: `timeline
    title ソフトウェア開発の進化
    %% --- 時代区分 ---
    section 1950s-1960s
        1957 : Fortran 誕生
             : 科学技術計算向け
        1958 : LISP 発表
             : 関数型プログラミングの始まり
        1964 : BASIC 公開
             : 教育用言語として普及
        1970 : UNIX 開発開始

    section 1970s-1980s
        1972 : C 言語登場
             : システム記述の標準に
        1980 : Smalltalk-80
             : 純粋オブジェクト指向
        1983 : C++ 公開
             : C に OOP を追加
        1985 : Windows 1.0 リリース

    section 1990s-2000s
        1995 : Java 発表
             : "Write Once, Run Anywhere"
        1995 : JavaScript 誕生
             : Web の動的化を実現
        2009 : Node.js 発表
             : JS がサーバーへ進出

    section 2010s-現在
        2012 : Rust 1.0 に向けた開発活発化
             : メモリ安全性と性能の両立
        2014 : Docker 1.0 リリース
             : コンテナ革命
        2024 : AI ペアプログラミング普及
             : LLM による開発支援が一般化`,
  },
  {
    label: "User Journey",
    source: `journey
    title ECサイトでの買い物体験（ユーザージャーニー）
    %% --- スコア: 1=不満, 5=満足 ---
    section サイト訪問・検索
        検索エンジンからサイトにアクセス: 3: ユーザー
        トップページを読み込む: 4: ユーザー
        商品をキーワード検索: 3: ユーザー
        検索結果を絞り込む: 2: ユーザー

    section 商品選択
        商品詳細ページを閲覧: 5: ユーザー
        レビューを読む: 4: ユーザー
        類似商品を比較: 3: ユーザー
        お気に入りに追加: 5: ユーザー

    section 購入プロセス
        カートに商品を追加: 5: ユーザー
        配送先情報を入力: 2: ユーザー
        支払い方法を選択: 3: ユーザー
        注文を確定: 4: ユーザー

    section 注文後
        確認メールを受信: 5: ユーザー
        配送状況を追跡: 4: ユーザー
        商品を受領: 5: ユーザー
        レビューを投稿: 3: ユーザー`,
  },
  {
    label: "Quadrant Chart",
    source: `quadrantChart
    title 技術選定マトリクス：費用対効果 vs 導入難易度
    %% --- 軸の範囲 ---
    x-axis 低コスト --> 高コスト
    y-axis 導入容易 --> 導入困難
    %% --- 各象限の意味 ---
    quadrant-1 高コスト・困難（慎重評価）
    quadrant-2 低コスト・困難（投資対効果大）
    quadrant-3 低コスト・容易（即採用候補）
    quadrant-4 高コスト・容易（無駄な出費）

    %% --- 各プロジェクトの位置 ---
    "既存のjQuery": [0.15, 0.2]
    "React移行": [0.45, 0.6]
    "Vue新規導入": [0.35, 0.35]
    "Rustバックエンド": [0.5, 0.85]
    "クラウド移行": [0.75, 0.55]
    "Kubernetes導入": [0.8, 0.9]
    "静的サイト生成": [0.2, 0.3]
    "マイクロサービス化": [0.7, 0.75]
    "MongoDB導入": [0.55, 0.4]
    "GraphQL API": [0.4, 0.5]`,
  },
  {
    label: "Requirement Diagram",
    source: `requirementDiagram
    %% --- 要件定義（識別子はASCII必須、text値はダブルクォート推奨） ---
    requirement MemorySafety {
        id: 1
        text: "実行時のメモリ安全性を保証する"
        risk: High
        verifymethod: Analysis
    }

    requirement Performance {
        id: 2
        text: "API応答を100ms以内に収める"
        risk: Medium
        verifymethod: Test
    }

    requirement Security {
        id: 3
        text: "全通信をTLS1.3で暗号化する"
        risk: High
        verifymethod: Inspection
    }

    functionalRequirement OAuth2Auth {
        id: 10
        text: "OAuth2.0フローを実装する"
    }

    %% --- 機能要素 ---
    element MemoryAllocator {
        type: "Module"
        docref: docs/memory.md
    }

    element APIGateway {
        type: "Infrastructure"
        docref: docs/gateway.md
    }

    element AuthService {
        type: "Microservice"
        docref: docs/auth.md
    }

    element TransportLayer {
        type: "Library"
        docref: docs/tls.md
    }

    %% --- 関係（Mermaid要件図固有の矢印構文: A -関係-> B） ---
    %% 関係キーワード: contains, copies, derives, satisfies, verifies, refines, traces
    MemoryAllocator - satisfies -> MemorySafety
    MemorySafety - verifies -> APIGateway
    APIGateway - traces -> Performance
    TransportLayer - satisfies -> Security
    AuthService - contains -> OAuth2Auth
    OAuth2Auth - copies -> Security`,
  },
  {
    label: "XYChart",
    source: `xychart-beta
    title "四半期売上推移（2023-2024年）"
    x-axis ["Q1", "Q2", "Q3", "Q4", "Q1", "Q2", "Q3", "Q4"]
    y-axis "売上（百万円）" 0 --> 500
    line [120, 185, 210, 280, 155, 240, 320, 410]
    line [90, 140, 175, 230, 110, 190, 250, 330]
    bar [60, 95, 130, 170, 80, 120, 165, 220]`,
  },
];
