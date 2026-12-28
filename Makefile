APP := .build/Déclic.app/Contents
SUITE := .build/Recette.app/Contents
SWIFTC := swiftc -parse-as-library -warnings-as-errors
# Les outils et les tests s’exécutent sur le Mac de compilation. Déclic cible toujours les puces Apple.
SWIFT := $(SWIFTC) -target $(shell uname -m)-apple-macosx14.0
MEDIA := Core/Media.swift Core/Scenes.swift
CORE := $(wildcard Core/*.swift)
SOURCES := $(wildcard App/*.swift) $(CORE)
WEB := $(wildcard Web/*) Assets/exercice.mjs Tools/assemble.mjs

.PHONY: app test unit integration lint verify
app: .build/signed
	lipo -verify_arch arm64 "$(APP)/MacOS/Declic"
	codesign --verify --deep --strict --verbose=2 ".build/Déclic.app"
	plutil -lint "$(APP)/Info.plist"

.build:
	mkdir -p .build

.build/assembler: Tools/Example.swift $(MEDIA) | .build
	$(SWIFT) -O $^ -o $@

.build/film: Tools/Demo.swift | .build
	$(SWIFT) -O $^ -o $@

.build/Luciole.mp4: .build/film
	.build/film

.build/photos.json: .build/assembler .build/Luciole.mp4
	.build/assembler

.build/Declic.icns: Tools/Icon.swift | .build
	swift Tools/Icon.swift
	iconutil -c icns .build/Declic.iconset -o $@

.build/Declic: $(SOURCES) | .build
	$(SWIFTC) -target arm64-apple-macosx14.0 -O $^ -o $@

.build/signed: .build/Declic .build/Declic.icns .build/photos.json .build/tour-ok App/Info.plist $(WEB) Makefile
	mkdir -p "$(APP)/MacOS" "$(APP)/Resources"
	cp .build/Declic "$(APP)/MacOS/Declic"
	cp App/Info.plist "$(APP)/Info.plist"
	cp .build/Declic.icns "$(APP)/Resources/"
	node Tools/assemble.mjs "$(APP)/Resources"
	cp .build/controls/PremierGuide.json "$(APP)/Resources/"
	codesign --force --sign - --timestamp=none ".build/Déclic.app"
	touch $@

.build/scene-tests: Core/Scenes.swift Tests/SceneTests.swift | .build
	$(SWIFT) $^ -o $@
.build/media-tests: $(MEDIA) Tests/MediaTests.swift | .build
	$(SWIFT) $^ -o $@
.build/print-tests: $(CORE) Tests/PrintTests.swift | .build
	$(SWIFT) $^ -o $@

unit: .build/scene-tests .build/media-tests .build/print-tests .build/photos.json
	node --test Tests/*.test.mjs
	.build/scene-tests
	.build/media-tests
	.build/print-tests

$(SUITE)/MacOS/Declic: $(SOURCES) Tests/Circuit.swift Tests/Tour.swift Tests/Robustesse.swift | .build
	mkdir -p "$(SUITE)/MacOS"
	$(SWIFT) -D CONTROLES $^ -o $@

integration: .build/tour-ok

ifneq (,$(filter test verify integration,$(MAKECMDGOALS)))
.PHONY: run-controls
.build/tour-ok: run-controls
endif

.build/tour-ok: $(SUITE)/MacOS/Declic .build/photos.json App/Info.plist $(WEB) Tests/interactions.js Makefile
	mkdir -p "$(SUITE)/Resources"
	cp App/Info.plist "$(SUITE)/Info.plist"
	plutil -replace CFBundleIdentifier -string app.declicmac.studio.recette "$(SUITE)/Info.plist"
	node Tools/assemble.mjs "$(SUITE)/Resources"
	$(SUITE)/MacOS/Declic
	touch $@

lint:
	oxlint --deny-warnings Web Tests/*.mjs Tests/*.js Assets/*.mjs Tools/*.mjs
	oxfmt --check Web/*.js Web/*.css Tests/*.mjs Tests/*.js Assets/*.mjs Tools/*.mjs
	plutil -lint App/Info.plist

test: unit integration
verify: lint test app
	node Tests/distribution.mjs
