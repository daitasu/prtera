<div align="center">
  <img src="../assets/logo.svg" alt="prtera のロゴ" width="120">
  <h1>prtera</h1>
  <p><b>自分に関わる open の PR を、org をまたいでターミナルに一覧する。</b></p>
  <p><a href="../README.md">English</a> | 日本語</p>
  <p>
    <img src="https://img.shields.io/badge/TypeScript-7.1-3178C6?style=for-the-badge&logoColor=white&logo=typescript" alt="TypeScript">
    <img src="https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logoColor=61DAFB&logo=react" alt="React">
    <img src="https://img.shields.io/badge/Ink-8-39C5CF?style=for-the-badge&logoColor=white&logo=gnometerminal" alt="Ink">
    <img src="https://img.shields.io/badge/Node.js-%E2%89%A5%2022-5FA04E?style=for-the-badge&logoColor=white&logo=nodedotjs" alt="Node.js">
    <img src="https://img.shields.io/badge/GitHub%20CLI-181717?style=for-the-badge&logoColor=white&logo=github" alt="GitHub CLI">
    <img src="https://img.shields.io/badge/pnpm-F69220?style=for-the-badge&logoColor=white&logo=pnpm" alt="pnpm">
  </p>
  <img src="../assets/screenshot.svg" alt="Review requests の一覧を表示した prtera の画面" width="888">
  <p><sub>画面は架空のデータで描いたサンプル。</sub></p>
</div>

名前は「PR」と、プテラノドンの「ptera」を組み合わせたもの。

## 一覧の種類

一覧は GitHub の Pull requests ページと同じ名前で 3 つに分かれる。

| 一覧 | 出す PR |
| --- | --- |
| `Review requests` | レビューを依頼された PR と、レビューを出した PR。後者には `Reviewed` の印が付く |
| `Created` | 自分が作成した PR |
| `Mentioned` | 自分以外が、PR の本文、コメント、レビューのどこかで自分をメンションした PR。bot のコメントは除き、bot が書いた本文は含む |

各行には次の列が並ぶ。

| 列 | 内容 |
| --- | --- |
| `Status` | `Review requested` / `Changes requested` / `Approved` / `Open` / `Draft` は GitHub の表記。`Bot only` は、GitHub のレビュー結果が承認でも変更の要求でもなく、レビューを依頼した相手か出した相手がいて、その全員が bot の PR を指す。`Open` はそれ以外で、必須レビューの設定が無いなどで GitHub がレビュー結果を返さない PR と、レビューが必須でも人やチームへのレビュー依頼が残っていない PR を指す |
| `PR` | `owner/repo#番号` |
| `Created`、`Updated` | 作成と最終更新からの経過時間。更新には bot のコメントなども含まれる |

並びは更新が新しい順。

## インストール

認証済みの [gh](https://cli.github.com/) と Node.js 22 以上が必要。

```sh
npx prtera         # インストールせずに実行する
npm i -g prtera    # コマンドとしてインストールする
```

asdf などで Node のバージョンを切り替えている場合、`npm i -g` は選択中の Node にだけ入り、バージョンが違うディレクトリでは起動できない。
`--prefix ~/.local` を付けると `~/.local/bin/prtera` に入り、どのディレクトリでも起動できる。

## 使い方

```sh
prtera               # 個人のリポジトリも含め、すべての org を横断する
prtera --org <org>   # その org に絞る
prtera --org me      # 自分の個人リポジトリ（<自分>/xxx）に絞る
```

## キー

| キー | 動作 |
| --- | --- |
| `Tab` | 一覧を切り替える（絞り込みは解除される） |
| `↑` `↓` / `j` `k` | 移動 |
| `/` | 作者で絞り込む（`Enter` で確定、`Esc` で解除） |
| `s` | 状態を順に切り替える |
| `Enter` | 選択中の PR をブラウザで開く |
| `r` | 最新の情報を取り直す |
| `q` / `Ctrl+C` | 終了 |

## 制限

- 自動では更新しない。`r` で取り直す。
- メンションは、最新 50 件のコメントと 30 件のレビューから探す。
- org 名を間違えてもエラーにはならず、0 件と表示する。

## 開発

```sh
pnpm install
pnpm start --org <org>
pnpm typecheck
pnpm test
```

## ライセンス

[MIT](../LICENSE)
