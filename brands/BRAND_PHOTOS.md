# Brand photos

Each brand page looks for photos in the public Supabase Storage bucket `images`.

Folder convention:

```
brand_images/<brand-slug>/
```

Brand slugs use the clean URL folder name, such as `jlg`, `bomag`, `hyster`, `john-deere`, `wacker-neuson`, and `skytrak`.

Example: `images/brand_images/jlg/jlg-1.jpg`

The public photo URL is:

```
https://kffjahvpapxekbjfhinm.supabase.co/storage/v1/object/public/images/brand_images/<brand-slug>/<file>
```

Put 3 or 4 photos in that folder. Use `.jpg`, `.jpeg`, `.png`, or `.webp`. The page shows up to 4 images and uses the brand name in the alt text. The file `.emptyFolderPlaceholder` is ignored.

If the folder is empty, missing, or the photos cannot be read, the gallery stays hidden.
