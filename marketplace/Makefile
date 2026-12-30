# The Sankofa catalog for Cozystack. See README.md.
COZYPKG ?= cozypkg
STAGE   ?= ../_output/catalog

.PHONY: check stage validate gen

check:            ## the catalog's own checks, mistakes included
	cd handbook && go vet . && go test .
	python3 tools/check.py
	shellcheck tools/*.sh tests/*.sh

stage:            ## the tree that is published, in STAGE
	tools/stage.sh $(STAGE)

validate:         ## Cozystack's validator, on STAGE
	$(COZYPKG) validate $(STAGE)

gen:              ## catalog entries from the charts
	python3 tools/gen-appdefs.py repos/sankofa/packages/system/sankofa-rd
