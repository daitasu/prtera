# ptera

自分に関わる open の PR を、org 横断でターミナルに一覧する。一覧は GitHub の Pull requests ページと同じ名前で 3 つに分かれる。

- `Review requests`: レビューを依頼された PR と、レビューを出した PR。後者には `Reviewed` の印が付く
- `Created`: 自分が作成した PR
- `Mentioned`: 自分以外が、PR の本文、コメント、レビューのどこかで自分をメンションした PR。bot のコメントは除き、bot が書いた本文は含む

`PR` の列は `owner/repo#番号` で出す。

状態は GitHub の表記で出す（`Review requested` / `Changes requested` / `Approved` / `Open` / `Draft`）。`Open` は、必須レビューの設定が無いなどで GitHub がレビュー結果を返さない PR を指す。

`Created` と `Updated` の列は、作成と最終更新からの経過時間を出す。更新には bot のコメントなども含まれる。並びは更新が新しい順。

## 使い方

認証済みの [gh](https://cli.github.com/) と Node.js 22 以上が必要。ブラウザで開く操作は macOS だけで動く。

```sh
npm i -g --prefix ~/.local github:daitasu/ptera
ptera               # 個人のリポジトリも含め、すべての org を横断する
ptera --org <org>   # その org に絞る
ptera --org me      # 自分の個人リポジトリ（<自分>/xxx）に絞る
```

`--prefix ~/.local` を付けると `~/.local/bin/ptera` に入る。付けないと asdf などで選択中の Node にだけ入り、Node の版が違うディレクトリでは起動できない。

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
